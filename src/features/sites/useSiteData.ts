import { useMemo } from 'react';
import { format } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useSiteLedger } from '@/data/repositories/siteRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { siteMoney, type SiteMoney, type SiteRow } from './logic';

/** Sites with their money and today's crew, for the list, Today and the overview. */
export function useSitesWithMoney() {
  const ws = useWorkspace();
  const sites = useSites();
  const today = useTodayData();
  const ledger = useSiteLedger();
  const date = format(new Date(), 'yyyy-MM-dd');

  const bySite = useMemo(() => {
    const m = new Map<string, { money: SiteMoney; todayPainters: number; stage: string | null; stagesDone: number; stagesTotal: number }>();
    if (!sites.data || !today.data || !ledger.data) return m;
    const att = today.data.attendance;
    for (const s of sites.data) {
      const st = ledger.data.stages.filter((x) => x.site_id === s.id).sort((a, b) => a.order_index - b.order_index);
      const active = st.find((x) => x.status === 'In Progress') ?? st.find((x) => x.status === 'Pending') ?? null;
      m.set(s.id, {
        money: siteMoney(s, att, ledger.data.materials, ledger.data.expenses, ledger.data.payments ?? []),
        todayPainters: new Set(att.filter((a) => a.site_id === s.id && a.date === date && a.shift_count > 0).map((a) => a.labour_id)).size,
        stage: active?.name ?? null,
        stagesDone: st.filter((x) => x.status === 'Completed').length,
        stagesTotal: st.length,
      });
    }
    return m;
  }, [sites.data, today.data, ledger.data, date]);

  return {
    sites: sites.data ?? ([] as SiteRow[]),
    bySite,
    attendance: today.data?.attendance ?? [],
    ledger: ledger.data,
    seesMoney: ws.role === 'Contractor',
    isPending: sites.isPending || today.isPending || ledger.isPending,
    isError: sites.isError && !sites.data,
    refetch: () => { sites.refetch(); today.refetch(); ledger.refetch(); },
    isRefetching: sites.isRefetching || today.isRefetching || ledger.isRefetching,
  };
}
