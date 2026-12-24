import { useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useSync } from '@/data/SyncProvider';
import { computeTodaySummary } from '@/features/today/summary';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Avatar, EmptyState, FigureGrid, SectionTitle } from '@/components/Surfaces';
import { PillList, PillRow, RoundIcon, TileRow, type Tile } from '@/components/Blocks';
import { Ring } from '@/components/Ring';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Icon } from '@/components/Icon';
import { barTone } from '@/features/sites/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { useTheme } from '@/theme/ThemeProvider';
import { useAlerts } from '@/features/notifications/useAlerts';
import { TodayJobCard } from '@/features/today/TodayJobCard';
import { AwayCard } from '@/features/today/AwayCard';
import { font } from '@/theme/tokens';
import { ListSkeleton } from '@/components/Skeleton';

type Alert = { key: string; title: string; sub: string; tone: 'bad' | 'warn' | 'acc'; href: Href };

const actions: (Tile & { href: Href })[] = [
  { key: 'attendance', label: 'Attendance', icon: 'attendance', href: '/attendance' },
  { key: 'work', label: 'Work entry', icon: 'workEntry', href: '/more/work-entry' },
  { key: 'photo', label: 'Photo', icon: 'camera', href: '/sites' },
  { key: 'report', label: 'Report', icon: 'report', href: '/more/daily-report' },
  { key: 'materials', label: 'Materials', icon: 'box', href: '/more/materials' },
  { key: 'visualiser', label: 'Visualiser', icon: 'visualiser', href: '/more/visualiser' },
];

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/**
 * Today, laid out as the Today artboard of the Airtel-style redesign: slim top bar, a row of tool
 * tiles, today's job as the hero card, then spaced-capital sections of pill rows. Figures come from
 * the same data as the web dashboard.
 */
export default function TodayScreen() {
  const ws = useWorkspace();
  const sites = useSites();
  const data = useTodayData();
  const money = useSitesWithMoney();
  const sync = useSync();
  const notes = useAlerts();
  const { colors } = useTheme();
  const today = format(new Date(), 'yyyy-MM-dd');

  const s = useMemo(() => data.data ? computeTodaySummary({ today, ...data.data }) : null, [data.data, today]);
  const running = (sites.data ?? []).filter((x) => x.status === 'Ongoing');
  const canPay = ws.role === 'Contractor';

  const figures = s ? [
    { label: 'Workers present', value: `${s.workingToday} / ${s.crewSize}` },
    { label: 'Wages today', value: formatINR(s.wagesToday) },
    canPay
      ? { label: 'Due this week', value: formatINR(s.dueThisWeek ?? 0), tone: (s.dueThisWeek ?? 0) > 0 ? ('warn' as const) : undefined }
      : { label: 'Sites running', value: String(running.length) },
    { label: 'Advances out', value: formatINR(s.advancesOut), tone: s.advancesOut > 0 ? ('bad' as const) : undefined },
  ] : [
    { label: 'Workers present', value: '—' }, { label: 'Wages today', value: '—' },
    { label: canPay ? 'Due this week' : 'Sites running', value: '—' }, { label: 'Advances out', value: '—' },
  ];

  const alerts = useMemo<Alert[]>(() => {
    const out: Alert[] = [];
    if (sync.failed > 0) out.push({ key: 'sync', title: `${sync.failed} ${sync.failed === 1 ? 'change' : 'changes'} didn't sync`, sub: 'Open Settings to retry', tone: 'bad', href: '/more/settings' });
    for (const site of running) {
      const x = money.bySite.get(site.id);
      if (!x || x.money.budget <= 0) continue;
      const tone = barTone(x.money.usedPct);
      if (tone === 'acc') continue;
      out.push({
        key: site.id, title: tone === 'bad' ? `${site.site_name} is over budget` : `${site.site_name} budget running low`,
        sub: `${x.money.usedPct}% used${x.stage ? ` · ${x.stage}` : ''}`, tone: tone === 'bad' ? 'bad' : 'warn',
        href: { pathname: '/sites/[id]', params: { id: site.id } },
      });
    }
    for (const r of s?.toRecover.slice(0, 3) ?? []) {
      out.push({ key: `adv-${r.labourId}`, title: `${r.name} · ${formatINR(r.amount)} advance`, sub: `Since ${format(parseISO(r.since), 'd MMM')} · ${r.count} ${r.count === 1 ? 'advance' : 'advances'}`, tone: 'acc', href: '/more/advances' });
    }
    return out.slice(0, 5);
  }, [sync.failed, running, money.bySite, s]);

  const off = !sync.online || sync.pending > 0 || sync.failed > 0;
  const syncText = !sync.online
    ? `No signal${sync.pending > 0 ? ` · ${sync.pending} ${sync.pending === 1 ? 'entry' : 'entries'} saved on phone` : ''}`
    : sync.failed > 0 ? `${sync.failed} failed to sync`
    : sync.pending > 0 || sync.syncing ? `Syncing ${sync.pending} ${sync.pending === 1 ? 'entry' : 'entries'}…`
    : `All synced${sync.lastSyncedAt ? ` · ${formatDistanceToNowStrict(sync.lastSyncedAt)} ago` : ''}`;

  return (
    <Screen contentGap={14} refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={money.refetch} />}>
      <ScreenHeader
        subtitle={format(new Date(), 'EEE, d MMM')}
        title={greeting(new Date().getHours())}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Pressable accessibilityRole="search" accessibilityLabel="Search projects, workers, materials and payments" onPress={() => router.push('/search')}
              hitSlop={4} style={styles.iconBtn}>
              <Icon name="search" size={22} color={colors.ink} strokeWidth={2} />
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push('/notifications')} hitSlop={4}
              accessibilityLabel={notes.unread.length ? `Notifications, ${notes.unread.length} new` : 'Notifications'} style={styles.iconBtn}>
              <Icon name="bell" size={22} color={colors.ink} strokeWidth={2} />
              {notes.unread.length ? (
                <View style={[styles.badge, { backgroundColor: colors.bad, borderColor: colors.canvas }]}>
                  <AppText style={styles.badgeTxt}>{notes.unread.length > 9 ? '9+' : notes.unread.length}</AppText>
                </View>
              ) : null}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/more/settings')} hitSlop={6} style={{ marginLeft: 4 }}>
              <Avatar label={initials(ws.org?.name ?? ws.displayName)} accent />
            </Pressable>
          </View>
        }
      />

      <TileRow label="Quick actions" tiles={actions} onPress={(k) => router.push(actions.find((a) => a.key === k)!.href)} />

      {off ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Sync: ${syncText}`} onPress={() => router.push('/more/settings')}
          style={[styles.sync, { backgroundColor: colors.chipWarnBg }]}>
          <View style={[styles.dot, { backgroundColor: colors.warn }]} />
          <AppText variant="label" style={{ flex: 1, color: colors.chipWarnFg }}>{syncText}</AppText>
        </Pressable>
      ) : null}

      <TodayJobCard />
      <AwayCard alerts={notes.alerts} />

      <View style={{ gap: 10 }}>
        <SectionTitle title="Today’s figures" />
        {data.isError && !data.data ? (
          <EmptyState title="Couldn't load today's figures" body="Connect once to load your data. After that it opens offline." />
        ) : !s && data.isPending ? (
          <ListSkeleton figures={4} rows={0} label="Loading today's figures" />
        ) : (
          <FigureGrid figures={figures} />
        )}
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Needs attention" action={alerts.length ? 'View all' : undefined} onAction={() => router.push('/notifications')} />
        {alerts.length === 0 ? (
          <AppText variant="caption" style={{ paddingHorizontal: 20 }}>Nothing needs you right now.</AppText>
        ) : (
          <PillList>
            {alerts.map((al) => (
              <PillRow key={al.key} title={al.title} subtitle={al.sub} onPress={() => router.push(al.href)}
                left={<RoundIcon icon={al.tone === 'acc' ? 'advances' : al.key === 'sync' ? 'refresh' : 'sites'} tone={al.tone} />} />
            ))}
          </PillList>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="My sites today" action={running.length ? 'View all' : undefined} onAction={() => router.push('/sites')} />
        {sites.isPending ? (
          <ListSkeleton rows={3} label="Loading sites" />
        ) : running.length === 0 ? (
          <AppText variant="caption" style={{ paddingHorizontal: 20 }}>No ongoing sites. They appear here once you add one under Projects.</AppText>
        ) : (
          <PillList>
            {running.slice(0, 6).map((site) => {
              const x = money.bySite.get(site.id);
              const people = s?.bySite.get(site.id)?.painters ?? x?.todayPainters ?? 0;
              const byStages = !!x && x.stagesTotal > 0;
              const progress = byStages ? Math.round((x.stagesDone / x.stagesTotal) * 100) : x?.money.usedPct ?? 0;
              const tone = byStages ? 'acc' : barTone(progress);
              const ring = tone === 'bad' ? colors.bad : tone === 'warn' ? colors.warn : colors.acc;
              return (
                <PillRow key={site.id} title={site.site_name} chevron={false}
                  subtitle={`${people} on site · ${progress}% ${byStages ? 'done' : 'of budget'}`}
                  accessibilityLabel={`${site.site_name}, ${people} on site, ${progress}% ${byStages ? 'of stages done' : 'of budget used'}`}
                  onPress={() => router.push({ pathname: '/sites/[id]', params: { id: site.id } })}
                  left={<RoundIcon icon="pin" tone={people > 0 ? 'ok' : 'mute'} />}
                  right={<Ring pct={progress} color={ring} size={34} stroke={5} />} />
              );
            })}
          </PillList>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { color: '#fff', fontSize: 10, lineHeight: 12, fontFamily: font.bold },
  sync: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
