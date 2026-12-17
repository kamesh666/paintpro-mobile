import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { FilterChips, SearchField } from '@/components/Controls';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Icon } from '@/components/Icon';
import { Ring } from '@/components/Ring';
import { Card, Chip, EmptyState } from '@/components/Surfaces';
import { barTone } from '@/features/sites/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { ListSkeleton } from '@/components/Skeleton';

type Filter = 'Ongoing' | 'On Hold' | 'Completed' | 'all';

/**
 * Projects — the "Projects" artboard: search, status pills, and a card per site
 * with a progress ring (stages done, or budget used when a site has no stages).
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
      <ScreenHeader title="Projects" right={can('sites.manage') ? (
        <Pressable accessibilityRole="button" accessibilityLabel="New project" onPress={() => router.push('/sites/new')}
          style={({ pressed }) => [styles.add, { backgroundColor: colors.acc, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
          <Icon name="plus" size={20} color={colors.onAcc} strokeWidth={2.4} />
        </Pressable>
      ) : null} />
      <View style={{ paddingHorizontal: 16 }}>
        <SearchField value={q} onChange={setQ} placeholder="Search" />
      </View>
      <FilterChips label="Project status" value={filter} onChange={setFilter} options={[
        { value: 'Ongoing', label: `Ongoing ${count('Ongoing')}` },
        { value: 'On Hold', label: `Paused ${count('On Hold')}` },
        { value: 'Completed', label: `Completed ${count('Completed')}` },
        { value: 'all', label: 'All' },
      ]} />
      {data.isPending && data.sites.length === 0 ? <ListSkeleton rows={6} label="Loading projects" />
        : data.isError ? <EmptyState title="Couldn't load projects" body="Connect once to load them; after that they open offline." />
        : rows.length === 0 ? <EmptyState title={q ? 'No projects match.' : filter === 'all' ? 'No projects yet' : `No ${filter === 'On Hold' ? 'paused' : filter.toLowerCase()} projects`}
            body={!q && filter !== 'Completed' && can('sites.manage') ? 'Tap + to add a project.' : undefined} />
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
            <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`${s.site_name}, ${status.label}, ${pct}% ${byStages ? 'complete' : 'of budget used'}`}
              onPress={() => router.push({ pathname: '/sites/[id]', params: { id: s.id } })}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Card padded style={styles.card}>
                <Ring pct={pct} color={ring} />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <AppText variant="title3" numberOfLines={1}>{s.site_name}</AppText>
                  <AppText variant="caption" numberOfLines={1}>{stageLine}</AppText>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingTop: 2 }}>
                    <Chip label={status.label} tone={status.tone} />
                    <AppText variant="caption" style={{ fontSize: 12 }}>{x?.todayPainters ?? 0} on site</AppText>
                  </View>
                </View>
                <AppText variant="title3" numeric style={{ fontSize: 18 }}>{pct}%</AppText>
              </Card>
            </Pressable>
          );
        })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
