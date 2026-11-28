import { useMemo } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { computeTodaySummary } from '@/features/today/summary';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Avatar, EmptyState, FigureGrid, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { Screen, ScreenHeader, SyncBadge } from '@/components/Chrome';
import { Button } from '@/components/Button';
import { Bar } from '@/components/Bar';
import { barTone } from '@/features/sites/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { useTheme } from '@/theme/ThemeProvider';

/** Today — the "Today" artboard. Figures match the web dashboard for the same data. */
export default function TodayScreen() {
  const ws = useWorkspace();
  const sites = useSites();
  const data = useTodayData();
  const money = useSitesWithMoney();
  const { colors } = useTheme();
  const today = format(new Date(), 'yyyy-MM-dd');

  const s = useMemo(() => data.data ? computeTodaySummary({ today, ...data.data }) : null, [data.data, today]);
  const visibleIds = useMemo(() => new Set((sites.data ?? []).map((x) => x.id)), [sites.data]);
  const running = (sites.data ?? []).filter((x) => x.status === 'Ongoing');
  const canPay = ws.role === 'Contractor';

  const figures = s ? [
    { label: 'Working today', value: String(s.workingToday), unit: `of ${s.crewSize}` },
    { label: 'Wages today', value: formatINR(s.wagesToday) },
    canPay
      ? { label: 'Due this week', value: formatINR(s.dueThisWeek ?? 0) }
      : { label: 'Sites running', value: String(running.length) },
    { label: 'Advances out', value: formatINR(s.advancesOut), tone: s.advancesOut > 0 ? ('warn' as const) : undefined },
  ] : [
    { label: 'Working today', value: '—' }, { label: 'Wages today', value: '—' },
    { label: canPay ? 'Due this week' : 'Sites running', value: '—' }, { label: 'Advances out', value: '—' },
  ];

  return (
    <Screen refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={money.refetch} />}>
      <ScreenHeader
        subtitle={format(new Date(), 'EEEE, d MMMM')}
        title="Today"
        right={<><SyncBadge /><Avatar label={initials(ws.org?.name ?? ws.displayName)} accent /></>}
      />
      {data.isError && !data.data ? (
        <EmptyState title="Couldn't load today's figures" body="Connect once to load your data. After that it opens offline." />
      ) : (
        <FigureGrid figures={figures} />
      )}

      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
        <Button title="Mark attendance" icon="attendance" onPress={() => router.push('/attendance')} style={{ flex: 1 }} />
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle title="Sites running" action="All sites" onAction={() => router.push('/sites')} />
        {sites.isPending ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Loading sites…</AppText>
        ) : running.length === 0 ? (
          <EmptyState title="No sites running" body="Ongoing sites appear here." />
        ) : (
          <ListGroup>
            {running.slice(0, 6).map((site) => {
              const t = s?.bySite.get(site.id);
              const x = money.bySite.get(site.id);
              const pct = x?.money.usedPct ?? 0;
              const tone = barTone(pct);
              return (
                <Pressable key={site.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/sites/[id]', params: { id: site.id } })}
                  accessibilityLabel={`${site.site_name}, ${pct}% of budget used, ${t?.painters ?? 0} painters today`}
                  style={({ pressed }) => [{ paddingHorizontal: 16, paddingVertical: 10, gap: 6 }, pressed && { backgroundColor: colors.wash }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <AppText variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{site.site_name}</AppText>
                    {x && x.money.budget > 0 ? <AppText variant="caption" numeric tone={tone === 'acc' ? 'ink2' : tone === 'warn' ? 'warn' : 'bad'} style={{ fontSize: 14 }}>{pct}%</AppText> : null}
                  </View>
                  {x && x.money.budget > 0 ? <Bar segments={[{ pct, tone }]} /> : null}
                  <AppText variant="caption">
                    {t ? `${t.painters} ${t.painters === 1 ? 'painter' : 'painters'} today` : 'No one marked today'}
                    {x?.stage ? ` · ${x.stage}` : ''}{tone === 'warn' ? ' · budget running low' : tone === 'bad' ? ' · over budget' : ''}
                  </AppText>
                </Pressable>
              );
            })}
          </ListGroup>
        )}
        {s && [...s.bySite.keys()].some((k) => k !== null && !visibleIds.has(k)) && ws.role === 'Contractor' ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Some painters are marked at sites that aren't ongoing.</AppText>
        ) : null}
      </View>

      {s && s.toRecover.length > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionTitle title="To recover" action="Advances" onAction={() => router.push("/more/advances")} />
          <ListGroup>
            {s.toRecover.slice(0, 5).map((r) => (
              <ListRow key={r.labourId} left={<Avatar label={initials(r.name)} />} title={r.name}
                subtitle={`${r.count} ${r.count === 1 ? 'advance' : 'advances'} · since ${format(parseISO(r.since), 'd MMM')}`}
                right={<AppText variant="title3" numeric>{formatINR(r.amount)}</AppText>} />
            ))}
          </ListGroup>
        </View>
      ) : null}
    </Screen>
  );
}
