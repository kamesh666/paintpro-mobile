import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import Storage from '@/data/kvStore';
import { supabase } from '@/data/supabase';
import { queryClient } from '@/data/queryClient';
import { clearLocalData } from '@/data/db';
import { setStorageAccount } from '@/data/accountStore';
import { buildOrgCode, orgIdFor, resolveWorkspace, type Workspace } from './workspace';
import { can as roleCan, type Capability } from './permissions';
import type { BusinessSetupFull } from '@/features/auth/signup';

/** needsMfa: signed in, waiting for the authenticator code. setPassword: signed in with an emailed reset code. */
type Status = 'loading' | 'signedOut' | 'needsMfa' | 'needsSetup' | 'setPassword' | 'ready';

type Result = { ok: true } | { ok: false; error: string; /** For the screens that act on it. */ reason?: 'confirm-email' | 'email-used' };

export type BusinessSetup = BusinessSetupFull;

type AuthValue = {
  status: Status;
  session: Session | null;
  workspace: Workspace | null;
  signIn: (email: string, password: string) => Promise<Result>;
  signUpContractor: (email: string, password: string, setup: BusinessSetup) => Promise<Result>;
  joinTeam: (email: string, password: string) => Promise<Result>;
  createBusiness: (setup: BusinessSetup) => Promise<Result>;
  resetPassword: (email: string) => Promise<Result>;
  /** Email a 6-digit sign-in code (existing accounts only). */
  sendEmailCode: (email: string) => Promise<Result>;
  /** Sign in with the emailed code; `reset` asks for a new password next. */
  verifyEmailCode: (email: string, code: string, reset: boolean) => Promise<Result>;
  /** The 6-digit code from the authenticator app, after signing in. */
  verifyMfa: (code: string) => Promise<Result>;
  setNewPassword: (password: string | null) => Promise<Result>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (c: Capability) => boolean;
};

const AuthContext = createContext<AuthValue | null>(null);
const CACHE_KEY = 'paintpro.workspace';
const RESET_KEY = 'paintpro.mustSetPassword';

const fail = (error: unknown): Result => ({
  ok: false,
  error: error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong. Try again.',
});

/** Whose workspace this phone has cached: the last account that was signed in and didn't sign out. */
async function cachedUserId(): Promise<string | null> {
  try { return (JSON.parse((await Storage.getItem(CACHE_KEY)) ?? 'null') as Workspace | null)?.userId ?? null; } catch { return null; }
}

async function loadWorkspace(session: Session): Promise<Workspace | null> {
  const userId = session.user.id;
  const email = session.user.email ?? '';

  const [owned, profile, byUser] = await Promise.all([
    supabase.from('organizations').select('*').eq('owner_id', userId).order('created_at').limit(1).maybeSingle(),
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('organization_members').select('*').eq('user_id', userId).eq('is_active', true).order('created_at').limit(1).maybeSingle(),
  ]);
  for (const r of [owned, profile, byUser]) if (r.error) throw r.error;

  let membership = byUser.data;
  if (!owned.data && !membership && email) {
    const byEmail = await supabase
      .from('organization_members').select('*').ilike('email', email).eq('is_active', true)
      .order('created_at').limit(1).maybeSingle();
    if (byEmail.error) throw byEmail.error;
    membership = byEmail.data;
  }

  let memberOrg = null;
  if (!owned.data && membership) {
    const o = await supabase.from('organizations').select('*').eq('id', membership.org_id).maybeSingle();
    memberOrg = o.data; // may be hidden by RLS for some setups; not fatal
  }

  return resolveWorkspace({ userId, email, ownedOrg: owned.data, membership, memberOrg, profile: profile.data });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  const resolve = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) {
      setStorageAccount(null);
      setWorkspace(null);
      setStatus('signedOut');
      return;
    }
    const lastUserId = await cachedUserId();
    if (lastUserId && lastUserId !== s.user.id) {
      // The last account's session ended without Sign out (it expired): its unsent entries and
      // cached screens must not carry over to this one.
      await Storage.removeItem(CACHE_KEY).catch(() => {});
      await clearLocalData().catch(() => {});
      queryClient.clear();
    }
    setStorageAccount(s.user.id, lastUserId === s.user.id);
    // Two-step verification on: nothing opens until the authenticator code is in.
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel().catch(() => null);
    if (aal?.data && aal.data.nextLevel === 'aal2' && aal.data.currentLevel !== 'aal2') {
      setWorkspace(null);
      setStatus('needsMfa');
      return;
    }
    const mustSetPassword = (await Storage.getItem(RESET_KEY).catch(() => null)) === s.user.id;
    try {
      const ws = await loadWorkspace(s);
      setWorkspace(ws);
      setStatus(ws ? (mustSetPassword ? 'setPassword' : 'ready') : 'needsSetup');
      if (ws) await Storage.setItem(CACHE_KEY, JSON.stringify(ws));
    } catch {
      // Offline at launch: fall back to the last workspace for this user.
      const cached = await Storage.getItem(CACHE_KEY).catch(() => null);
      const ws = cached ? (JSON.parse(cached) as Workspace) : null;
      if (ws && ws.userId === s.user.id) {
        setWorkspace(ws);
        setStatus('ready');
      } else {
        setWorkspace(null);
        setStatus('needsSetup');
      }
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => resolve(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'TOKEN_REFRESHED') {
        setSession(s);
        return;
      }
      // Defer: awaiting Supabase calls inside this callback can deadlock supabase-js.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED' || event === 'MFA_CHALLENGE_VERIFIED') setTimeout(() => resolve(s), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [resolve]);

  const createBusiness = useCallback(async (setup: BusinessSetup): Promise<Result> => {
    const { data } = await supabase.auth.getSession();
    const s = data.session;
    if (!s) return fail('Sign in first.');
    const uid = s.user.id;
    const orgId = orgIdFor(uid);
    const name = setup.businessName.trim() || `${setup.fullName.trim()} Painting Solutions`;
    const now = new Date().toISOString();

    const currency = setup.currency || '₹';
    const orgCode = buildOrgCode(setup.fullName || name);
    const nul = (v?: string | null) => (v && v.trim()) || null;
    const yard = nul(setup.yard);
    const address = yard ?? nul([setup.city, setup.yard].filter(Boolean).join(', '));

    // Same records the web's sign-up makes, so the account looks the same on both.
    const org = await supabase.from('organizations').upsert({
      id: orgId, name, org_code: orgCode, owner_id: uid, org_type: setup.orgType ?? 'contractor',
      currency, phone_number: nul(setup.phone), address, created_at: now, updated_at: now,
    }, { onConflict: 'id' });
    if (org.error) return fail(org.error);

    const prof = await supabase.from('profiles').upsert({
      id: uid, full_name: setup.fullName.trim(), business_name: name, phone_number: nul(setup.phone),
      role: 'Contractor', org_id: orgId, org_name: name, org_code: orgCode, currency,
      trade_specialization: nul(setup.tradeSpecialization), primary_operating_hub: nul(setup.city),
      gstin: nul(setup.gstin), gst_number: nul(setup.gstin), contractor_license: nul(setup.license),
      depot_address: yard, address, created_at: now, updated_at: now,
    }, { onConflict: 'id' });
    if (prof.error) return fail(prof.error);

    // The trade picked at sign-up becomes the business's trade (as on the web). Not fatal.
    if (setup.tradeCode) {
      const db = supabase as unknown as { from: (t: string) => { upsert: (v: object, o: object) => PromiseLike<unknown> } };
      await Promise.resolve(db.from('org_trades').upsert({ org_id: orgId, trade_code: setup.tradeCode }, { onConflict: 'org_id,trade_code', ignoreDuplicates: true })).catch(() => {});
    }

    await resolve(s);
    return { ok: true };
  }, [resolve]);

  const value = useMemo<AuthValue>(() => ({
    status,
    session,
    workspace,
    can: (c) => roleCan(workspace?.role, c),
    refresh: async () => resolve((await supabase.auth.getSession()).data.session),

    signIn: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      return error ? fail(error) : { ok: true };
    },

    signUpContractor: async (email, password, setup) => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        // Kept on the login too, so "Set up your business" can finish after the email is confirmed.
        options: { data: {
          full_name: setup.fullName, business_name: setup.businessName, phone_number: setup.phone,
          org_type: setup.orgType, trade_code: setup.tradeCode, trade_specialization: setup.tradeSpecialization,
          primary_operating_hub: setup.city, gstin: setup.gstin, contractor_license: setup.license, depot_address: setup.yard, currency: setup.currency,
        } },
      });
      if (error) return fail(error);
      if (data.user && data.user.identities?.length === 0) {
        return { ok: false, reason: 'email-used', error: 'An account with this email already exists. Sign in instead.' };
      }
      if (!data.session) {
        return { ok: false, reason: 'confirm-email', error: 'Account created. Confirm your email with the link we sent, then sign in to finish setting up.' };
      }
      return createBusiness(setup);
    },

    joinTeam: async (email, password) => {
      const clean = email.trim().toLowerCase();
      // The contractor usually creates the supervisor login (manage-supervisor). Try sign-in first.
      const signIn = await supabase.auth.signInWithPassword({ email: clean, password });
      if (!signIn.error) return { ok: true };
      const { data, error } = await supabase.auth.signUp({ email: clean, password });
      if (error) return fail(error);
      if (data.user && data.user.identities?.length === 0) {
        return fail('This email already has a login. Use the password your contractor gave you.');
      }
      if (!data.session) return fail('Check your email to confirm it, then sign in.');
      return { ok: true };
    },

    createBusiness,

    resetPassword: async (email) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
      return error ? fail(error) : { ok: true };
    },

    sendEmailCode: async (email) => {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
      if (!error) return { ok: true };
      // Supabase answers this way for an email with no account, when sign-ups via code are off.
      if (/signups? not allowed|user not found/i.test(error.message)) return fail('No PaintPro account uses this email. Check it, or set up your business.');
      return fail(error);
    },

    verifyEmailCode: async (email, code, reset) => {
      const clean = email.trim().toLowerCase();
      if (reset) await Storage.setItem(RESET_KEY, 'pending').catch(() => {});
      const { data, error } = await supabase.auth.verifyOtp({ email: clean, token: code.trim(), type: 'email' });
      if (error || !data.user) {
        await Storage.removeItem(RESET_KEY).catch(() => {});
        return fail(/expired|invalid/i.test(error?.message ?? '') ? 'That code is wrong or has expired. Send a new one.' : error ?? 'Couldn’t sign in.');
      }
      if (reset) await Storage.setItem(RESET_KEY, data.user.id).catch(() => {});
      else await Storage.removeItem(RESET_KEY).catch(() => {});
      if (data.session) await resolve(data.session);
      return { ok: true };
    },

    verifyMfa: async (code) => {
      const factors = await supabase.auth.mfa.listFactors();
      if (factors.error) return fail(factors.error);
      const totp = factors.data.totp[0];
      if (!totp) return fail('No authenticator is set up on this account.');
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: code.trim() });
      if (error) return fail(/invalid|expired/i.test(error.message) ? 'That code didn’t match. Use the newest code in your authenticator app.' : error);
      await resolve((await supabase.auth.getSession()).data.session);
      return { ok: true };
    },

    setNewPassword: async (password) => {
      if (password != null) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return fail(error);
      }
      await Storage.removeItem(RESET_KEY).catch(() => {});
      await resolve((await supabase.auth.getSession()).data.session);
      return { ok: true };
    },

    signOut: async () => {
      await Storage.removeItem(RESET_KEY).catch(() => {});
      await supabase.auth.signOut().catch(() => {});
      await Storage.removeItem(CACHE_KEY).catch(() => {});
      await clearLocalData().catch(() => {});
      queryClient.clear();
    },
  }), [createBusiness, resolve, session, status, workspace]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For screens that only render when signed in with a workspace. */
export function useWorkspace(): Workspace {
  const { workspace } = useAuth();
  if (!workspace) throw new Error('No workspace: this screen must be inside the signed-in app.');
  return workspace;
}

export function useRole() {
  const { workspace, can } = useAuth();
  return { role: workspace?.role ?? null, can, isContractor: workspace?.role === 'Contractor' };
}
