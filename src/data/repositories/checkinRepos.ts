import { useMutation, useQuery } from '@tanstack/react-query';
import { format, subDays } from 'date-fns';
import { supabase } from '../supabase';
import { useSync } from '../SyncProvider';
import { newId } from '../ids';
import { useAuth, useWorkspace } from '@/auth/AuthProvider';
import { DEFAULT_RADIUS_M, judge, sitesInSave, type CheckinRow, type Reading } from '@/features/attendance/checkins';
import { currentFix } from '@/features/sites/gps';
import { siteLatLng } from '@/features/sites/location';
import { useSites } from './sitesRepo';
import { useServerFeatures } from './siteRepos';

/** The business's "away" distance (Business details), 200 m until it's set. */
export function useRadius(): number {
  const ws = useWorkspace();
  return (ws.org as { attendance_radius_m?: number } | null)?.attendance_radius_m ?? DEFAULT_RADIUS_M;
}

/**
 * After today's attendance is saved: read GPS once and queue one check-in per site in the save
 * (offline-safe, through the outbox). Never throws, so it can't spoil a save that worked.
 */
export function useRecordCheckin() {
  const ws = useWorkspace();
  const sync = useSync();
  const sites = useSites();
  const features = useServerFeatures();
  const radius = useRadius();
  return async (date: string, rows: { site_id: string | null; is_casual_work?: boolean; shift_count: number | string }[]) => {
    try {
      if (features.data?.checkins !== true || date !== format(new Date(), 'yyyy-MM-dd')) return null;
      const perSite = sitesInSave(rows);
      if (perSite.size === 0) return null;
      let reading: Reading;
      try { const f = await currentFix(); reading = { ok: true, lat: f.lat, lng: f.lng, accuracy: f.accuracy }; }
      catch (e) { reading = { ok: false, note: ((e as Error).message || 'No GPS').slice(0, 120) }; }
      const now = new Date().toISOString();
      const results = [];
      for (const [siteId, painters] of perSite) {
        const site = sites.data?.find((s) => s.id === siteId);
        const j = judge(site ? siteLatLng(site) : null, reading, radius);
        await sync.queue({ entity: 'attendance_checkins', op: 'upsert', payload: {
          id: newId('chk'), org_id: ws.orgId, site_id: siteId, date, marked_by: ws.userId, marked_by_name: ws.displayName,
          painters, ...j, marked_at: now, created_at: now, updated_at: now,
        } });
        results.push({ siteId, siteName: site?.site_name ?? 'Site', ...j });
      }
      return results;
    } catch {
      return null;
    }
  };
}

/** Check-ins from the last 14 days (for alerts and the check-ins screen). */
export function useCheckins() {
  const ws = useWorkspace();
  const features = useServerFeatures();
  return useQuery({
    queryKey: ['checkins', ws.orgId],
    enabled: features.data?.checkins === true,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const since = format(subDays(new Date(), 14), 'yyyy-MM-dd');
      const { data, error } = await supabase.from('attendance_checkins').select('*').eq('org_id', ws.orgId).gte('date', since)
        .order('marked_at', { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as CheckinRow[];
    },
  });
}

/** Change the business's "away" distance (owner, online). */
export function useSetRadius() {
  const ws = useWorkspace();
  const { refresh } = useAuth();
  return useMutation({
    mutationFn: async (m: number) => {
      if (!ws.org || ws.org.owner_id !== ws.userId) throw new Error('Only the business owner can change this.');
      const { error } = await supabase.from('organizations').update({ attendance_radius_m: m, updated_at: new Date().toISOString() }).eq('id', ws.org.id);
      if (error) throw error;
      await refresh();
    },
  });
}
