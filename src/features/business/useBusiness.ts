import { useCallback, useEffect, useMemo } from 'react';
import { useMutation } from '@tanstack/react-query';
import { accountStore } from '@/data/accountStore';
import { supabase } from '@/data/supabase';
import { useAuth, useWorkspace } from '@/auth/AuthProvider';
import { DEFAULT_EXTRAS, extrasColumns, extrasToUpload, hasExtrasColumns, mergeBusiness, type Business, type BusinessExtras } from './business';

/** Has bank and UPI details that print on quotations, so it must never carry over to another account. */
const extrasStore = accountStore<BusinessExtras>('paintpro.businessExtras.v1', (saved) => ({ ...DEFAULT_EXTRAS, ...saved }));
/** The account whose phone-only details were already copied to the database. */
let copiedUpFor: string | null = null;

/** The business details for PDFs and the business screen. */
export function useBusiness(): Business {
  const ws = useWorkspace();
  const { refresh } = useAuth();
  const x = extrasStore.use();
  // Details saved by an older version live only on this phone: copy them up once.
  useEffect(() => {
    if (copiedUpFor === ws.userId || ws.role !== 'Contractor' || !hasExtrasColumns(ws.profile)) return;
    const missing = extrasToUpload(ws.profile, extrasStore.read());
    copiedUpFor = ws.userId;
    if (!missing) return;
    supabase.from('profiles').update({ ...missing, updated_at: new Date().toISOString() }).eq('id', ws.userId)
      .then(({ error }) => { if (error) copiedUpFor = null; else refresh().catch(() => {}); });
  }, [ws.role, ws.profile, ws.userId, refresh]);
  return useMemo(() => mergeBusiness(ws.profile, ws.org, x, ws.email, ws.displayName), [ws.profile, ws.org, ws.email, ws.displayName, x]);
}

/** Save: shared fields to the database (owner only, online), the rest on this phone. */
export function useSaveBusiness() {
  const ws = useWorkspace();
  const { refresh } = useAuth();
  const saveExtras = useCallback((e: BusinessExtras) => extrasStore.write(e), []);
  const mutation = useMutation({
    mutationFn: async (b: Business) => {
      const now = new Date().toISOString();
      const nul = (s: string) => s.trim() || null;
      const prof = await supabase.from('profiles').update({
        business_name: b.name.trim(), full_name: b.owner.trim() || ws.displayName, phone_number: nul(b.phone), address: nul(b.address),
        gstin: nul(b.gstin), gst_number: nul(b.gstin), pan_number: nul(b.pan), contractor_license: nul(b.license),
        tagline: nul(b.tagline), trade_specialization: nul(b.services), org_name: b.name.trim(),
        ...(hasExtrasColumns(ws.profile) ? extrasColumns(b) : {}), updated_at: now,
      }).eq('id', ws.userId);
      if (prof.error) throw prof.error;
      if (ws.org && ws.org.owner_id === ws.userId) {
        const org = await supabase.from('organizations').update({ name: b.name.trim(), phone_number: nul(b.phone), address: nul(b.address), updated_at: now }).eq('id', ws.org.id);
        if (org.error) throw org.error;
      }
      saveExtras({ email: b.email.trim(), altPhone: b.altPhone.trim(), website: b.website.trim(), state: b.state.trim(), bank: b.bank, upi: b.upi.trim(), sac: b.sac.trim(), validityDays: b.validityDays, terms: b.terms });
      await refresh();
    },
  });
  return mutation;
}
