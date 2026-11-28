import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import { supabase } from '@/data/supabase';
import { queryClient } from '@/data/queryClient';
import { clearLocalData } from '@/data/db';
import { buildOrgCode, orgIdFor, resolveWorkspace, type Workspace } from './workspace';
import { can as roleCan, type Capability } from './permissions';

type Status = 'loading' | 'signedOut' | 'needsSetup' | 'ready';

type Result = { ok: true } | { ok: false; error: string };

export type BusinessSetup = { fullName: string; businessName: string; phone: string };

type AuthValue = {
  status: Status;
  session: Session | null;
  workspace: Workspace | null;
  signIn: (email: string, password: string) => Promise<Result>;
  signUpContractor: (email: string, password: string, setup: BusinessSetup) => Promise<Result>;
  joinTeam: (email: string, password: string) => Promise<Result>;
  createBusiness: (setup: BusinessSetup) => Promise<Result>;
  resetPassword: (email: string) => Promise<Result>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (c: Capability) => boolean;
};

const AuthContext = createContext<AuthValue | null>(null);
const CACHE_KEY = 'paintpro.workspace';

const fail = (error: unknown): Result => ({
  ok: false,
  error: error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong. Try again.',
});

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
      setWorkspace(null);
      setStatus('signedOut');
      return;
    }
    try {
      const ws = await loadWorkspace(s);
      setWorkspace(ws);
      setStatus(ws ? 'ready' : 'needsSetup');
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
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') setTimeout(() => resolve(s), 0);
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

    const org = await supabase.from('organizations').upsert({
      id: orgId, name, org_code: buildOrgCode(setup.fullName || name), owner_id: uid,
      currency: '₹', phone_number: setup.phone || null, created_at: now, updated_at: now,
    }, { onConflict: 'id' });
    if (org.error) return fail(org.error);

    const prof = await supabase.from('profiles').upsert({
      id: uid, full_name: setup.fullName.trim(), business_name: name, phone_number: setup.phone || null,
      role: 'Contractor', org_id: orgId, org_name: name, currency: '₹', created_at: now, updated_at: now,
    }, { onConflict: 'id' });
    if (prof.error) return fail(prof.error);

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
        options: { data: { full_name: setup.fullName, business_name: setup.businessName, phone_number: setup.phone } },
      });
      if (error) return fail(error);
      if (data.user && data.user.identities?.length === 0) {
        return fail('An account with this email already exists. Sign in instead.');
      }
      if (!data.session) {
        return fail('Account created. Confirm your email with the link we sent, then sign in to finish setting up.');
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

    signOut: async () => {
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
