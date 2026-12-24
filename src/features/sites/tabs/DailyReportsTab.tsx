import { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { useDailyReports, useDailyReportsReady } from '@/data/repositories/dailyReportRepos';
import { asWeather, linesOf, newReportId, shareText, type DailyReportRow, type Weather } from '@/features/fieldwork/dailyReports';
import { useFieldLog } from '@/features/fieldwork/localLog';
import { whatsappLink } from '@/features/sites/location';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Banner, Screen } from '@/components/Chrome';
import { Icon, type IconName } from '@/components/Icon';
import { PillButton } from '@/components/Blocks';
import { EmptyState, SectionTitle } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import type { SiteRow } from '../logic';

const WX_ICON: Record<Weather, IconName> = { Sunny: 'sun', Cloudy: 'cloud', Rain: 'rain', 'Heavy rain': 'rain' };

/** Project → Work → Daily reports: today's report first (or a button to write it), then past days. */
export function DailyReportsTab({ site }: { site: SiteRow }) {
  const { colors } = useTheme();
  const { can } = useRole();
  const ws = useWorkspace();
  const toast = useToast();
  const ready = useDailyReportsReady();
  const reports = useDailyReports();
  const { logs } = useFieldLog();
  const today = format(new Date(), 'yyyy-MM-dd');

  // Until the table exists, show what this phone saved.
  const rows = useMemo<DailyReportRow[]>(() => {
    if (ready === true) return (reports.data ?? []).filter((r) => r.site_id === site.id);
    return logs.dailyReports.filter((r) => r.siteId === site.id).map((r): DailyReportRow => ({
      id: newReportId(r.siteId, r.date), org_id: ws.orgId, site_id: r.siteId, project_id: null, date: r.date, weather: asWeather(r.weather),
      workers_present: r.present, work_done: r.lines.join('\n'), issues: r.issues || null, photo_paths: [],
      created_by: ws.userId, created_by_name: null, created_at: r.at, updated_at: r.at,
    })).filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i);
  }, [ready, reports.data, logs.dailyReports, site.id, ws.orgId, ws.userId]);
  const hasToday = rows.some((r) => r.date === today);
  const canWrite = can('field.add') && site.status === 'Ongoing';

  const open = (date: string) => router.push({ pathname: '/sites/daily-report', params: { site: site.id, date } });
  const share = (r: DailyReportRow) =>
    Linking.openURL(whatsappLink(shareText(r, site.site_name, ws.org?.name))).catch(() => toast.error('Couldn’t open WhatsApp'));

  return (
    <Screen contentGap={12}>
      {ready === false ? <Banner>Can’t reach daily reports on the server, so these are the ones saved on this phone.</Banner> : null}
      {canWrite && !hasToday ? (
        <View style={{ paddingHorizontal: 16 }}>
          <PillButton title="Write today’s report" icon="report" onPress={() => open(today)} />
        </View>
      ) : null}
      {ready === true && reports.isPending ? <ListSkeleton rows={3} label="Loading daily reports" />
        : rows.length === 0 ? (
          <EmptyState title="No daily reports yet" body="Write one at the end of the day: weather, who came, what got done and what held work up." />
        ) : (
          <>
            <SectionTitle title={`${rows.length} ${rows.length === 1 ? 'report' : 'reports'}`} />
            {rows.map((r) => {
              const w = asWeather(r.weather);
              const lines = linesOf(r);
              const photos = r.photo_paths?.length ?? 0;
              const meta = [w, r.workers_present != null ? `${r.workers_present} present` : null, r.created_by_name].filter(Boolean).join(' · ');
              return (
              <Pressable key={r.id} accessibilityRole="button" onPress={() => open(r.date)}
                accessibilityLabel={`Report for ${format(parseISO(r.date), 'EEEE d MMMM')}. ${meta}. ${lines.length} lines of work. Open to read or edit`}
                style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                <View style={styles.head}>
                  <View style={[styles.wx, { backgroundColor: colors.tile }]}>
                    <Icon name={w ? WX_ICON[w] : 'report'} size={20} color={colors.ink} strokeWidth={1.9} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="bodyMedium" style={{ fontSize: 16 }}>{r.date === today ? 'Today' : format(parseISO(r.date), 'EEE, d MMM')}</AppText>
                    {meta ? <AppText variant="caption" numberOfLines={1}>{meta}</AppText> : null}
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Share on WhatsApp" hitSlop={8} onPress={() => share(r)} style={styles.share}>
                    <Icon name="share" size={20} color={colors.accInk} strokeWidth={2} />
                  </Pressable>
                </View>
                {lines.slice(0, 4).map((l, i) => (
                  <View key={i} style={styles.line}>
                    <View style={[styles.dot, { backgroundColor: colors.acc }]} />
                    <AppText style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{l}</AppText>
                  </View>
                ))}
                {lines.length > 4 ? <AppText variant="caption">+{lines.length - 4} more</AppText> : null}
                {r.issues ? (
                  <View style={[styles.issue, { backgroundColor: colors.chipWarnBg }]}>
                    <AppText style={{ color: colors.chipWarnFg, fontSize: 13, lineHeight: 18 }} numberOfLines={3}>{r.issues}</AppText>
                  </View>
                ) : null}
                {photos ? <AppText variant="caption">{photos} {photos === 1 ? 'photo' : 'photos'} added on the web</AppText> : null}
              </Pressable>
              );
            })}
          </>
        )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, borderRadius: 22, padding: 14, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wx: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  share: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingLeft: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  issue: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
});
