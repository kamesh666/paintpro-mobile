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
import { Avatar, Card, EmptyState, FigureGrid } from '@/components/Surfaces';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Icon, type IconName } from '@/components/Icon';
import { Bar } from '@/components/Bar';
import { barTone } from '@/features/sites/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { useTheme } from '@/theme/ThemeProvider';
import { useAlerts } from '@/features/notifications/useAlerts';
import { TodayJobCard } from '@/features/today/TodayJobCard';
import { AwayCard } from '@/features/today/AwayCard';
import { font, gradient } from '@/theme/tokens';
import { ListSkeleton, Skeleton } from '@/components/Skeleton';

type Alert = { key: string; title: string; sub: string; tone: 'bad' | 'warn' | 'acc'; href: Href };

const actions: { label: string; icon: IconName; bg: string; href: Href }[] = [
  { label: 'Attendance', icon: 'attendance', bg: gradient.green, href: '/attendance' },
  { label: 'Work entry', icon: 'workEntry', bg: gradient.purple, href: '/more/work-entry' },
  { label: 'Photo', icon: 'camera', bg: gradient.blue, href: '/sites' },
  { label: 'Report', icon: 'report', bg: gradient.sunset, href: '/more/daily-report' },
];

/** Today, laid out as the "Today" artboard on the Mobile app page. Figures come from the same data as the web dashboard. */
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
  const dot = { bad: colors.bad, warn: colors.warn, acc: colors.acc } as const;

  return (
    <Screen refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={money.refetch} />}>
      <ScreenHeader
        subtitle={format(new Date(), 'EEEE, d MMMM')}
        title="Today"
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable accessibilityRole="button" onPress={() => router.push('/notifications')} hitSlop={6}
              accessibilityLabel={notes.unread.length ? `Notifications, ${notes.unread.length} new` : 'Notifications'}
              style={[styles.bell, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
              <Icon name="bell" size={20} color={colors.ink} strokeWidth={2} />
              {notes.unread.length ? (
                <View style={[styles.badge, { backgroundColor: colors.bad, borderColor: colors.canvas }]}>
                  <AppText style={styles.badgeTxt}>{notes.unread.length > 9 ? '9+' : notes.unread.length}</AppText>
                </View>
              ) : null}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/more/settings')} hitSlop={6}>
              <Avatar label={initials(ws.org?.name ?? ws.displayName)} accent />
            </Pressable>
          </View>
        }
      />

      <Pressable accessibilityRole="search" accessibilityLabel="Search projects, workers, materials and payments" onPress={() => router.push('/search')}
        style={[styles.searchBar, { backgroundColor: colors.wash2 }]}>
        <Icon name="search" size={18} color={colors.ink3} strokeWidth={2} />
        <AppText tone="ink3" style={{ fontSize: 16 }} numberOfLines={1}>Search projects, workers, materials…</AppText>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={`Sync: ${syncText}`} onPress={() => router.push('/more/settings')}
        style={[styles.sync, { backgroundColor: off ? colors.chipWarnBg : colors.chipOkBg }]}>
        <View style={[styles.dot, { backgroundColor: off ? colors.warn : colors.ok }]} />
        <AppText variant="label" style={{ flex: 1, color: off ? colors.chipWarnFg : colors.chipOkFg }}>{syncText}</AppText>
      </Pressable>

      <AwayCard alerts={notes.alerts} />
      <TodayJobCard />

      {data.isError && !data.data ? (
        <EmptyState title="Couldn't load today's figures" body="Connect once to load your data. After that it opens offline." />
      ) : !s && data.isPending ? (
        <ListSkeleton figures={4} rows={0} label="Loading today's figures" />
      ) : (
        <FigureGrid figures={figures} />
      )}

      <View accessibilityLabel="Quick actions" style={styles.actions}>
        {actions.map((a) => (
          <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={() => router.push(a.href)}
            style={({ pressed }) => [styles.action, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
            <View style={[styles.actionTile, { backgroundImage: a.bg, boxShadow: colors.shadowLift }]}>
              <Icon name={a.icon} size={24} color="#FFFFFF" strokeWidth={2} />
            </View>
            <AppText variant="label" style={{ fontSize: 12, textAlign: 'center' }} numberOfLines={1}>{a.label}</AppText>
          </Pressable>
        ))}
      </View>

      <Card padded style={{ gap: 4 }}>
        <View style={styles.cardHead}>
          <AppText variant="title2" accessibilityRole="header">Needs attention</AppText>
          <Pressable accessibilityRole="link" onPress={() => router.push('/sites')} hitSlop={10}>
            <AppText tone="acc">All</AppText>
          </Pressable>
        </View>
        {alerts.length === 0 ? (
          <AppText variant="caption" style={{ paddingVertical: 10 }}>Nothing needs you right now.</AppText>
        ) : alerts.map((al) => (
          <Pressable key={al.key} accessibilityRole="button" accessibilityLabel={`${al.title}. ${al.sub}`} onPress={() => router.push(al.href)}
            style={({ pressed }) => [styles.alert, { borderTopColor: colors.line }, pressed && { opacity: 0.6 }]}>
            <View style={[styles.alertDot, { backgroundColor: dot[al.tone] }]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium" numberOfLines={1}>{al.title}</AppText>
              <AppText variant="caption" numberOfLines={1}>{al.sub}</AppText>
            </View>
            <Icon name="chevronRight" size={14} color={colors.ink3} strokeWidth={2.2} />
          </Pressable>
        ))}
      </Card>

      <Card padded style={{ gap: 12 }}>
        <AppText variant="title2" accessibilityRole="header">Sites today</AppText>
        {sites.isPending ? (
          <View style={{ gap: 14 }} accessibilityLabel="Loading sites">
            {[0, 1, 2].map((i) => <View key={i} style={{ gap: 8 }}><Skeleton width={['60%', '45%', '52%'][i] as `${number}%`} height={15} /><Skeleton height={6} r={3} /></View>)}
          </View>
        ) : running.length === 0 ? (
          <AppText variant="caption">No ongoing sites. They appear here once you add one under Projects.</AppText>
        ) : running.slice(0, 6).map((site) => {
          const x = money.bySite.get(site.id);
          const people = s?.bySite.get(site.id)?.painters ?? x?.todayPainters ?? 0;
          const progress = x && x.stagesTotal > 0 ? Math.round((x.stagesDone / x.stagesTotal) * 100) : x?.money.usedPct ?? 0;
          const tone = x && x.stagesTotal > 0 ? 'acc' : barTone(progress);
          return (
            <Pressable key={site.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/sites/[id]', params: { id: site.id } })}
              accessibilityLabel={`${site.site_name}, ${people} on site, ${progress}% ${x && x.stagesTotal > 0 ? 'of stages done' : 'of budget used'}`}
              style={({ pressed }) => [{ gap: 8 }, pressed && { opacity: 0.6 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <AppText variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{site.site_name}</AppText>
                <AppText variant="caption">{people} on site</AppText>
              </View>
              <Bar segments={[{ pct: progress, tone }]} />
            </Pressable>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { color: '#fff', fontSize: 10, lineHeight: 12, fontFamily: font.bold },
  searchBar: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 44, borderRadius: 12 },
  sync: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  action: { flex: 1, alignItems: 'center', gap: 8 },
  actionTile: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, minHeight: 52 },
  alertDot: { width: 10, height: 10, borderRadius: 5 },
});
