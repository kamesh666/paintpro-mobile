import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Fab, FilterChips } from '@/components/Controls';
import { Screen, ScreenHeader, SyncBadge } from '@/components/Chrome';
import { Card, Chip, EmptyState } from '@/components/Surfaces';
import { barTone } from '@/features/sites/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';

type Filter = 'Ongoing' | 'On Hold' | 'Completed';

/** Sites — the "Sites" artboard: cards with budget used, today's crew and stage. */
export default function SitesScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const data = useSitesWithMoney();
  const [filter, setFilter] = useState<Filter>('Ongoing');
  const count = (f: Filter) => data.sites.filter((s) => s.status === f).length;
  const rows = useMemo(() => data.sites.filter((s) => s.status === filter), [data.sites, filter]);

  return (
    <View style={{ flex: 1 }}>
      <Screen refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={data.refetch} />}>
        <ScreenHeader title="Sites" right={<SyncBadge />} />
        <FilterChips label="Site status" value={filter} onChange={setFilter} options={[
          { value: 'Ongoing', label: `Ongoing ${count('Ongoing')}` },
          { value: 'On Hold', label: `On hold ${count('On Hold')}` },
          { value: 'Completed', label: `Completed ${count('Completed')}` },
        ]} />
        {data.isPending && data.sites.length === 0 ? <EmptyState title="Loading sites…" />
          : data.isError ? <EmptyState title="Couldn't load sites" body="Connect once to load them; after that they open offline." />
          : rows.length === 0 ? <EmptyState title={`No ${filter.toLowerCase()} sites`} body={filter === 'Ongoing' && can('sites.manage') ? 'Tap + to add a site.' : undefined} />
          : rows.map((s) => {
            const x = data.bySite.get(s.id);
            const pct = x?.money.usedPct ?? 0;
            const tone = barTone(pct);
            return (
              <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`${s.site_name}, ${s.client_name}, ${pct}% of budget used`}
                onPress={() => router.push({ pathname: '/sites/[id]', params: { id: s.id } })}>
                {({ pressed }) => (
                  <Card padded style={pressed ? { backgroundColor: colors.wash } : undefined}>
                    <View style={{ gap: 10 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <AppText variant="title3">{s.site_name}</AppText>
                          <AppText variant="caption" numberOfLines={1}>{s.client_name}{s.address ? ` · ${s.address}` : ''}</AppText>
                        </View>
                        <Chip label={s.site_type} tone={s.site_type === 'Contract' ? 'acc' : 'mute'} />
                      </View>
                      {x && x.money.budget > 0 ? (
                        <>
                          <Bar segments={[{ pct, tone }]} />
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <AppText variant="caption" tone={tone === 'acc' ? 'ink2' : tone === 'warn' ? 'warn' : 'bad'}>
                              {data.seesMoney ? `${formatINR(x.money.spent)} of ${formatINR(x.money.budget)} used` : 'Budget used'}
                            </AppText>
                            <AppText variant="caption" numeric tone={tone === 'acc' ? 'ink' : tone === 'warn' ? 'warn' : 'bad'} style={{ fontWeight: '600' }}>{pct}%</AppText>
                          </View>
                        </>
                      ) : null}
                      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
                        <AppText variant="caption">{x?.todayPainters ?? 0} today</AppText>
                        {x?.stagesTotal ? <AppText variant="caption">{x.stage ?? 'All done'} · {x.stagesDone} of {x.stagesTotal}</AppText> : null}
                        <AppText variant="caption">Since {format(parseISO(s.start_date), 'd MMM')}</AppText>
                      </View>
                    </View>
                  </Card>
                )}
              </Pressable>
            );
          })}
        <View style={{ height: 72 }} />
      </Screen>
      {can('sites.manage') ? <Fab label="New site" onPress={() => router.push('/sites/new')} /> : null}
    </View>
  );
}
