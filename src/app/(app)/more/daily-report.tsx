import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useFieldLog, type DailyReport } from '@/features/fieldwork/localLog';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { FilterChips } from '@/components/Controls';
import { ModalBar, Screen } from '@/components/Chrome';
import { Icon, type IconName } from '@/components/Icon';
import { Card, EmptyState } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';

const WEATHER: { key: DailyReport['weather']; label: string; icon: IconName; color: string }[] = [
  { key: 'sun', label: 'Sunny', icon: 'sun', color: '#F08A00' },
  { key: 'cloud', label: 'Cloudy', icon: 'cloud', color: '#8E8E93' },
  { key: 'rain', label: 'Rain', icon: 'rain', color: '#0A84FF' },
];

/** Daily report — the "Daily report" artboard: weather, crew from attendance, work done, issues. Saved on this phone. */
export default function DailyReportScreen() {
  const { colors } = useTheme();
  const sites = useSites();
  const today = useTodayData();
  const { addDailyReport } = useFieldLog();
  const date = format(new Date(), 'yyyy-MM-dd');
  const ongoing = useMemo(() => (sites.data ?? []).filter((s) => s.status === 'Ongoing'), [sites.data]);

  const [siteId, setSiteId] = useState<string | null>(null);
  const [weather, setWeather] = useState<DailyReport['weather']>('sun');
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [issues, setIssues] = useState('');
  const [sent, setSent] = useState(false);

  const site = ongoing.find((s) => s.id === siteId) ?? ongoing[0] ?? null;
  const present = useMemo(() => site
    ? new Set((today.data?.attendance ?? []).filter((a) => a.site_id === site.id && a.date === date && a.shift_count > 0).map((a) => a.labour_id)).size
    : 0, [today.data, site, date]);

  const addLine = () => {
    const t = draft.trim();
    if (!t) return;
    setLines((l) => [...l, t]);
    setDraft('');
    setSent(false);
  };
  const submit = () => {
    if (!site || lines.length === 0) return;
    addDailyReport({ siteId: site.id, date, weather, present, lines, issues: issues.trim() });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSent(true);
  };

  if (!site) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ModalBar title="Daily report" />
        {sites.isPending ? <ListSkeleton rows={3} label="Loading projects" /> : <EmptyState title="No ongoing projects" body="A daily report is written for an ongoing project." />}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ModalBar title="Daily report" action="Save" onAction={submit} actionDisabled={sent || lines.length === 0} />
      <Screen contentGap={16}>
        {sent ? (
          <View accessibilityRole="alert" style={[styles.sent, { backgroundColor: colors.chipOkBg }]}>
            <Icon name="check" size={18} color={colors.chipOkFg} strokeWidth={2.6} />
            <AppText variant="bodyMedium" style={{ color: colors.chipOkFg, flex: 1 }}>Saved on this phone</AppText>
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 16, gap: 4 }}>
          <AppText variant="caption">{site.site_name}</AppText>
          <AppText accessibilityRole="header" style={{ fontSize: 28, lineHeight: 34, fontFamily: font.bold, letterSpacing: -0.8 }}>{format(new Date(), 'EEEE, d MMM')}</AppText>
        </View>

        {ongoing.length > 1 ? (
          <FilterChips label="Project" value={site.id} onChange={(v) => { setSiteId(v); setSent(false); }}
            options={ongoing.map((s) => ({ value: s.id, label: s.site_name }))} />
        ) : null}

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <AppText variant="section" tone="ink3">Weather</AppText>
          <View style={styles.weather} accessibilityRole="radiogroup" accessibilityLabel="Weather">
            {WEATHER.map((w) => {
              const on = w.key === weather;
              return (
                <Pressable key={w.key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={w.label}
                  onPress={() => { setWeather(w.key); setSent(false); }}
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
          <AppText numeric style={{ fontSize: 20, fontFamily: font.bold }}>{present} <AppText variant="caption" style={{ fontSize: 12 }}>from attendance</AppText></AppText>
        </Card>

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <AppText variant="section" tone="ink3">Work done</AppText>
          {lines.map((t, i) => (
            <View key={`${i}-${t}`} style={[styles.line, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
              <View style={[styles.bullet, { backgroundColor: colors.acc }]} />
              <AppText style={{ flex: 1 }}>{t}</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${t}`} hitSlop={10}
                onPress={() => { setLines((l) => l.filter((_, j) => j !== i)); setSent(false); }}>
                <AppText tone="ink3" style={{ fontSize: 18 }}>×</AppText>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={addLine} returnKeyType="done" blurOnSubmit={false}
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
          <TextInput value={issues} onChangeText={(t) => { setIssues(t); setSent(false); }} multiline numberOfLines={3}
            placeholder="Anything that held work up" placeholderTextColor={colors.ink3} accessibilityLabel="Issues" maxFontSizeMultiplier={1.3}
            style={[styles.input, { minHeight: 90, paddingTop: 12, textAlignVertical: 'top', borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink }]} />
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sites/[id]', params: { id: site.id, tab: 'Photos' } })}
          style={({ pressed }) => [styles.photos, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          <View style={[styles.photoIco, { backgroundColor: colors.accWash }]}>
            <Icon name="camera" size={20} color={colors.accWashInk} strokeWidth={2} />
          </View>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>Add today’s photos</AppText>
          <Icon name="chevronRight" size={16} color={colors.ink3} strokeWidth={2.2} />
        </Pressable>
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
