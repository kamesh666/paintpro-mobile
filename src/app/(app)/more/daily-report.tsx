import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { format, isValid, parseISO } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { useWorkspace } from '@/auth/AuthProvider';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useDailyReports, useDailyReportsReady, useSaveDailyReport } from '@/data/repositories/dailyReportRepos';
import { useSync } from '@/data/SyncProvider';
import { asWeather, linesOf, shareText, type DailyReportRow, type Weather } from '@/features/fieldwork/dailyReports';
import { useFieldLog } from '@/features/fieldwork/localLog';
import { whatsappLink } from '@/features/sites/location';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { FilterChips } from '@/components/Controls';
import { ModalBar, Screen } from '@/components/Chrome';
import { Icon, type IconName } from '@/components/Icon';
import { Card, EmptyState } from '@/components/Surfaces';
import { PillButton } from '@/components/Blocks';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import type { SiteRow } from '@/features/sites/logic';

const WEATHER: { key: Weather; label: string; icon: IconName; color: string }[] = [
  { key: 'Sunny', label: 'Sunny', icon: 'sun', color: '#F08A00' },
  { key: 'Cloudy', label: 'Cloudy', icon: 'cloud', color: '#8E8E93' },
  { key: 'Rain', label: 'Rain', icon: 'rain', color: '#0A84FF' },
  { key: 'Heavy rain', label: 'Heavy rain', icon: 'rain', color: '#0058B0' },
];

/**
 * Daily report — weather, crew from attendance, work done, issues — for one project and day.
 * Saved to the web app's daily_reports table (offline-safe through the outbox), so the whole business
 * sees it under the project's Work → Daily reports and on the web; one report per project per day,
 * so opening a saved day — from the phone or the web — edits it. Photos added on the web are kept.
 * Opened with `site` and `date` params from a project, or for today from Today's tiles.
 */
export default function DailyReportScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ site?: string; date?: string }>();
  const sites = useSites();
  const reports = useDailyReports();
  const ready = useDailyReportsReady();
  const today = format(new Date(), 'yyyy-MM-dd');
  const date = params.date && isValid(parseISO(params.date)) && params.date <= today ? params.date : today;
  const ongoing = useMemo(() => (sites.data ?? []).filter((s) => s.status === 'Ongoing' || s.id === params.site), [sites.data, params.site]);
  const [siteId, setSiteId] = useState<string | null>(params.site ?? null);
  const site = ongoing.find((s) => s.id === siteId) ?? ongoing[0] ?? null;
  const existing = site ? reports.data?.find((r) => r.site_id === site.id && r.date === date) ?? null : null;
  const loadingSaved = ready === true && reports.isPending;

  if (!site || loadingSaved) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ModalBar title="Daily report" />
        {sites.isPending || loadingSaved ? <ListSkeleton rows={3} label="Loading" /> : <EmptyState title="No ongoing projects" body="A daily report is written for an ongoing project." />}
      </View>
    );
  }

  return (
    // Saved reports load before the form, so it starts from the saved one; saving doesn't reset it.
    <ReportForm key={`${site.id}-${date}`} site={site} date={date} existing={existing}
      sites={ongoing} onSite={setSiteId} lockSite={!!params.site} />
  );
}

function ReportForm({ site, date, existing, sites, onSite, lockSite }: {
  site: SiteRow; date: string; existing: DailyReportRow | null; sites: SiteRow[]; onSite: (id: string) => void; lockSite: boolean;
}) {
  const { colors } = useTheme();
  const ws = useWorkspace();
  const sync = useSync();
  const toast = useToast();
  const todayData = useTodayData();
  const ready = useDailyReportsReady();
  const save = useSaveDailyReport();
  const { addDailyReport } = useFieldLog();
  const isToday = date === format(new Date(), 'yyyy-MM-dd');

  const [weather, setWeather] = useState<Weather>(asWeather(existing?.weather) ?? 'Sunny');
  const [lines, setLines] = useState<string[]>(() => (existing ? linesOf(existing) : []));
  const [draft, setDraft] = useState('');
  const [issues, setIssues] = useState(existing?.issues ?? '');
  const [saved, setSaved] = useState<DailyReportRow | 'phone' | null>(null);
  const [busy, setBusy] = useState(false);

  const fromAttendance = useMemo(() => isToday
    ? new Set((todayData.data?.attendance ?? []).filter((a) => a.site_id === site.id && a.date === date && a.shift_count > 0).map((a) => a.labour_id)).size
    : null, [todayData.data, site.id, date, isToday]);
  const present = fromAttendance ?? existing?.workers_present ?? null;
  const edited = () => setSaved(null);

  const addLine = () => {
    const t = draft.trim();
    if (!t) return;
    setLines((l) => [...l, t]);
    setDraft('');
    edited();
  };
  const submit = async () => {
    const all = draft.trim() ? [...lines, draft.trim()] : lines;
    if (all.length === 0 || busy) return;
    if (draft.trim()) { setLines(all); setDraft(''); }
    const input = { siteId: site.id, date, weather, present, lines: all, issues: issues.trim() };
    setBusy(true);
    try {
      if (ready === true) setSaved(await save(input, existing));
      else { addDailyReport({ ...input, weather, present: present ?? 0 }); setSaved('phone'); }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      toast.error("Couldn't save the report", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const share = () => {
    const row = saved && saved !== 'phone' ? saved : null;
    const text = shareText(row ?? { date, weather, workers_present: present, work_done: lines.join('\n'), issues, created_by_name: ws.displayName || null },
      site.site_name, ws.org?.name);
    Linking.openURL(whatsappLink(text)).catch(() => toast.error('Couldn’t open WhatsApp'));
  };

  const savedLine = saved === 'phone' ? 'Saved on this phone'
    : saved ? (sync.online ? 'Saved · everyone in the business can see it' : 'Saved · sends when you’re back online') : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ModalBar title="Daily report" action={busy ? 'Saving…' : existing && !saved ? 'Update' : 'Save'} onAction={submit}
        actionDisabled={busy || !!saved || (lines.length === 0 && !draft.trim())} />
      <Screen contentGap={16}>
        {savedLine ? (
          <View accessibilityRole="alert" style={[styles.sent, { backgroundColor: colors.chipOkBg }]}>
            <Icon name="check" size={18} color={colors.chipOkFg} strokeWidth={2.6} />
            <AppText variant="bodyMedium" style={{ color: colors.chipOkFg, flex: 1 }}>{savedLine}</AppText>
          </View>
        ) : existing ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16 }}>
            Saved {format(parseISO(existing.updated_at), 'd MMM, HH:mm')}{existing.created_by_name ? ` by ${existing.created_by_name}` : ''}. Changes update this report.
          </AppText>
        ) : null}

        <View style={{ paddingHorizontal: 16, gap: 4 }}>
          <AppText variant="caption">{site.site_name}</AppText>
          <AppText accessibilityRole="header" style={{ fontSize: 26, lineHeight: 32, fontFamily: font.bold, letterSpacing: -0.6 }}>
            {format(parseISO(date), 'EEEE, d MMM')}
          </AppText>
        </View>

        {sites.length > 1 && !lockSite ? (
          <FilterChips label="Project" value={site.id} onChange={onSite} options={sites.map((s) => ({ value: s.id, label: s.site_name }))} />
        ) : null}

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <AppText variant="section" tone="ink3">Weather</AppText>
          <View style={styles.weather} accessibilityRole="radiogroup" accessibilityLabel="Weather">
            {WEATHER.map((w) => {
              const on = w.key === weather;
              return (
                <Pressable key={w.key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={w.label}
                  onPress={() => { setWeather(w.key); edited(); }}
                  style={[styles.wx, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.accWash : colors.surface }]}>
                  <Icon name={w.icon} size={26} color={w.color} strokeWidth={1.9} />
                  <AppText variant="label" tone="ink">{w.label}</AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Card padded style={styles.present}>
          <AppText>Workers present</AppText>
          <AppText numeric style={{ fontSize: 20, fontFamily: font.bold }}>
            {present ?? '—'} <AppText variant="caption" style={{ fontSize: 12 }}>{fromAttendance !== null ? 'from attendance' : present !== null ? 'as saved' : 'not noted'}</AppText>
          </AppText>
        </Card>

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <AppText variant="section" tone="ink3">Work done</AppText>
          {lines.map((t, i) => (
            <View key={`${i}-${t}`} style={[styles.line, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
              <View style={[styles.bullet, { backgroundColor: colors.acc }]} />
              <AppText style={{ flex: 1 }}>{t}</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${t}`} hitSlop={10}
                onPress={() => { setLines((l) => l.filter((_, j) => j !== i)); edited(); }}>
                <AppText tone="ink3" style={{ fontSize: 18 }}>×</AppText>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={draft} onChangeText={(t) => { setDraft(t); edited(); }} onSubmitEditing={addLine} returnKeyType="done" blurOnSubmit={false}
              placeholder="Add a line" placeholderTextColor={colors.ink3} accessibilityLabel="Add work done" maxFontSizeMultiplier={1.3}
              style={[styles.input, { flex: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Add line" onPress={addLine}
              style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.acc, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
              <Icon name="plus" size={18} color={colors.onAcc} strokeWidth={2.4} />
            </Pressable>
          </View>
        </View>

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <AppText variant="section" tone="ink3">Issues</AppText>
          <TextInput value={issues} onChangeText={(t) => { setIssues(t); edited(); }} multiline numberOfLines={3}
            placeholder="Anything that held work up" placeholderTextColor={colors.ink3} accessibilityLabel="Issues" maxFontSizeMultiplier={1.3}
            style={[styles.input, { minHeight: 90, paddingTop: 12, textAlignVertical: 'top', borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink }]} />
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sites/[id]', params: { id: site.id, tab: 'Photos' } })}
          style={({ pressed }) => [styles.photos, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          <View style={[styles.photoIco, { backgroundColor: colors.accWash }]}>
            <Icon name="camera" size={20} color={colors.accWashInk} strokeWidth={2} />
          </View>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>{isToday ? 'Add today’s photos' : 'Project photos'}</AppText>
          <Icon name="chevronRight" size={16} color={colors.ink3} strokeWidth={2.2} />
        </Pressable>

        {saved || existing ? (
          <View style={{ paddingHorizontal: 16 }}>
            <PillButton title="Share on WhatsApp" icon="share" outline={!saved} onPress={share} />
          </View>
        ) : null}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  sent: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 },
  weather: { flexDirection: 'row', gap: 8 },
  wx: { flex: 1, height: 74, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 4 },
  present: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 18, paddingVertical: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 },
  bullet: { width: 6, height: 6, borderRadius: 3 },
  input: { minHeight: 46, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, fontFamily: font.regular, fontSize: 16 },
  addBtn: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  photos: { marginHorizontal: 16, padding: 14, paddingHorizontal: 16, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  photoIco: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
