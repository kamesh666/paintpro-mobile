import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/data/supabase';

/** The account's authenticator (two-step verification), if one is switched on. */
export function useTotpFactor() {
  return useQuery({
    queryKey: ['mfaFactors'],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return { verified: data.totp[0] ?? null, unverified: data.all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified') };
    },
  });
}
export const useRefreshFactors = () => { const qc = useQueryClient(); return () => qc.invalidateQueries({ queryKey: ['mfaFactors'] }); };

/** Supabase returns the QR as an SVG data URI; react-native-svg wants the markup. */
export function qrSvg(dataUri: string): string | null {
  const i = dataUri.indexOf(',');
  if (!dataUri.startsWith('data:image/svg+xml') || i < 0) return null;
  const body = dataUri.slice(i + 1);
  if (dataUri.slice(0, i).includes(';base64')) return null;
  try { return decodeURIComponent(body); } catch { return body; }
}

/** "JBSWY3DPEHPK3PXP" → "JBSW Y3DP EHPK 3PXP": easier to type into an authenticator by hand. */
export const groupKey = (secret: string) => secret.replace(/\s/g, '').match(/.{1,4}/g)?.join(' ') ?? secret;
