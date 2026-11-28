import { useQuery } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { qk } from '../queryClient';
import { useWorkspace } from '@/auth/AuthProvider';
import { filterVisibleSites } from '@/auth/permissions';
import type { Database } from '@shared/types/database';

export type SiteRow = Database['public']['Tables']['sites']['Row'];

export const sitesRepo = {
  async list(orgId: string): Promise<SiteRow[]> {
    const { data, error } = await supabase.from('sites').select('*').eq('org_id', orgId).order('start_date', { ascending: false });
    if (error) throw error;
    return data;
  },
};

/** Sites this user may see. Supervisors are filtered by assigned_site_ids (empty = all). */
export function useSites() {
  const ws = useWorkspace();
  return useQuery({
    queryKey: qk.sites(ws.orgId),
    queryFn: () => sitesRepo.list(ws.orgId),
    select: (rows) => filterVisibleSites(ws.role, ws.assignedSiteIds, rows),
  });
}
