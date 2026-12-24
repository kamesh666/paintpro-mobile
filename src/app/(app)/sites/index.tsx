import { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { SearchField } from '@/components/Controls';
import { PillAction, PillRow, TileRow } from '@/components/Blocks';
import { font } from '@/theme/tokens';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Ring } from '@/components/Ring';
import { Chip, EmptyState } from '@/components/Surfaces';
import { barTone } from '@/features/sites/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { ListSkeleton } from '@/components/Skeleton';

type Filter = 'Ongoing' | 'On Hold' | 'Completed' | 'all';

/**
 * Projects — the Projects artboard of the redesign: search, status tiles with counts, and a pill
 * row per site with a progress ring (stages done, or budget used when a site has no stages).
 */
export default function ProjectsScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const data = useSitesWithMoney();
  const [filter, setFilter] = useState<Filter>('Ongoing');
  const [q, setQ] = useState('');
  const count = (f: Filter) => data.sites.filter((s) => f === 'all' || s.status === f).length;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.sites.filter((s) => (filter === 'all' || s.status === filter)
      && (!needle || `${s.site_name} ${s.client_name} ${s.address ?? ''}`.toLowerCase().includes(needle)));
  }, [data.sites, filter, q]);

  return (
    <Screen contentGap={12} refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={data.refetch} />}>
      <ScreenHeader title="Projects" subtitle={`${count('Ongoing')} running · ${count('On Hold')} paused`}
        right={can('sites.manage') ? <PillAction label="New" accessibilityLabel="New project" onPress={() => router.push('/sites/new')} /> : null} />
      <View style={{ paddingHorizontal: 16 }}>
        <SearchField value={q} onChange={setQ} placeholder="Search" />
      </View>
      <TileRow label="Project status" value={filter} onPress={(k) => setFilter(k as Filter)} tiles={[
        { key: 'Ongoing', label: 'Running', icon: 'sites', badge: String(count('Ongoing')) },
        { key: 'On Hold', label: 'Paused', icon: 'alert', badge: String(count('On Hold')) },
        { key: 'Completed', label: 'Done', icon: 'check', badge: String(count('Completed')) },
        { key: 'all', label: 'All', icon: 'grid' },
      ]} />
      {data.isPending && data.sites.length === 0 ? <ListSkeleton rows={6} label="Loading projects" />
        : data.isError ? <EmptyState title="Couldn't load projects" body="Connect once to load them; after that they open offline." />
        : rows.length === 0 ? <EmptyState title={q ? 'No projects match.' : filter === 'all' ? 'No projects yet' : `No ${filter === 'On Hold' ? 'paused' : filter.toLowerCase()} projects`}
            body={!q && filter !== 'Completed' && can('sites.manage') ? 'Tap New to add a project.' : undefined} />
        : rows.map((s) => {
          const x = data.bySite.get(s.id);
          const byStages = !!x && x.stagesTotal > 0;
          const used = x?.money.usedPct ?? 0;
          const pct = byStages ? Math.round((x.stagesDone / x.stagesTotal) * 100) : used;
          const budgetTone = x && x.money.budget > 0 ? barTone(used) : 'acc';
          const ring = s.status === 'Completed' ? colors.ok : budgetTone === 'bad' ? colors.bad : budgetTone === 'warn' ? colors.warn : colors.acc;
          const status = s.status === 'Completed' ? { label: 'Completed', tone: 'ok' as const }
            : s.status === 'On Hold' ? { label: 'Paused', tone: 'mute' as const }
            : budgetTone === 'bad' ? { label: 'Over budget', tone: 'bad' as const }
            : budgetTone === 'warn' ? { label: 'Budget low', tone: 'warn' as const }
            : { label: 'On track', tone: 'ok' as const };
          const stageLine = byStages ? `${x.stage ?? 'All stages done'} · ${x.stagesDone}/${x.stagesTotal} stages`
            : x && x.money.budget > 0 && data.seesMoney ? `${formatINR(x.money.spent)} of ${formatINR(x.money.budget)} used`
            : s.client_name;
          return (
            <View key={s.id} style={{ paddingHorizontal: 16 }}>
              <PillRow title={s.site_name} subtitle={`${stageLine} · ${x?.todayPainters ?? 0} on site`} chevron={false}
                accessibilityLabel={`${s.site_name}, ${status.label}, ${pct}% ${byStages ? 'complete' : 'of budget used'}`}
                onPress={() => router.push({ pathname: '/sites/[id]', params: { id: s.id } })}
                left={<View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ring pct={pct} color={ring} size={44} stroke={5} />
                  <AppText numeric style={{ position: 'absolute', fontSize: 11, lineHeight: 14, fontFamily: font.bold }}>{pct}%</AppText>
                </View>}
                right={<Chip label={status.label} tone={status.tone} />} />
            </View>
          );
        })}
    </Screen>
  );
}
