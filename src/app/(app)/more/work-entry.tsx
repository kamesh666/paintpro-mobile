import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { useLabours } from '@/data/repositories/fieldRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useFieldLog } from '@/features/fieldwork/localLog';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { FilterChips } from '@/components/Controls';
import { ModalBar, Screen } from '@/components/Chrome';
import { Card } from '@/components/Surfaces';

/** Piece-rate work for a painting crew: unit and a starting rate the crew is usually paid. */
const WORK = [
  { key: 'putty', label: 'Putty', unit: 'sqft', rate: 6 },
  { key: 'primer', label: 'Primer', unit: 'sqft', rate: 3 },
  { key: 'emulsion', label: 'Emulsion', unit: 'sqft', rate: 5 },
  { key: 'texture', label: 'Texture', unit: 'sqft', rate: 18 },
  { key: 'enamel', label: 'Enamel', unit: 'sqft', rate: 8 },
] as const;
type WorkKey = (typeof WORK)[number]['key'];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

/** Work entry — the piece-rate artboard: work, worker, big quantity and a number pad. Saved on this phone. */
export default function WorkEntryScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const labours = useLabours();
  const sites = useSites();
  const { logs, addWorkEntry } = useFieldLog();
  const workers = useMemo(() => (labours.data ?? []).filter((l) => l.is_active && !l.is_deleted), [labours.data]);
  const ongoing = useMemo(() => (sites.data ?? []).filter((s) => s.status === 'Ongoing'), [sites.data]);

  const [work, setWork] = useState<WorkKey>('putty');
  const [who, setWho] = useState<string | null>(null);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState(false);

  const w = WORK.find((x) => x.key === work)!;
  const worker = workers.find((l) => l.id === who) ?? workers[0];
  const site = ongoing.find((s) => s.id === siteId) ?? ongoing[0] ?? null;
  const qty = parseFloat(q) || 0;
  const amount = qty * w.rate;
  const can = qty > 0 && !!worker && !saved;
  const [openedAt] = useState(() => Date.now());
  const weekTotal = useMemo(() => logs.workEntries.filter((e) => openedAt - Date.parse(e.at) < 7 * 864e5).reduce((s, e) => s + e.qty * e.rate, 0), [logs.workEntries, openedAt]);

  const tap = (k: string) => {
    setSaved(false);
    setQ((v) => {
      if (k === '⌫') return v.slice(0, -1);
      if (k === '.' && v.includes('.')) return v;
      if (v.length >= 7) return v;
      return (v === '0' ? '' : v) + k;
    });
  };

  const save = () => {
    if (!can || !worker) return;
    addWorkEntry({ siteId: site?.id ?? null, work: w.label, unit: w.unit, workerId: worker.id, worker: worker.name, qty, rate: w.rate });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSaved(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ModalBar title="Work entry" />
      <Screen contentGap={16}>
        {ongoing.length > 1 ? (
          <View style={{ gap: 8 }}>
            <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 16 }}>Site</AppText>
            <FilterChips label="Site" value={site?.id ?? ''} onChange={(v) => { setSiteId(v); setSaved(false); }}
              options={ongoing.map((s) => ({ value: s.id, label: s.site_name }))} />
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 16 }}>Work</AppText>
          <FilterChips<WorkKey> label="Work" value={work} onChange={(v) => { setWork(v); setSaved(false); }}
            options={WORK.map((x) => ({ value: x.key, label: x.label }))} />
        </View>
        <View style={{ gap: 8 }}>
          <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 16 }}>Worker or gang</AppText>
          {workers.length === 0 ? (
            <AppText variant="caption" style={{ paddingHorizontal: 16 }}>{labours.isPending ? 'Loading workers…' : 'Add workers under More › Workers first.'}</AppText>
          ) : (
            <FilterChips label="Worker" value={worker?.id ?? ''} onChange={(v) => { setWho(v); setSaved(false); }}
              options={workers.map((l) => ({ value: l.id, label: l.name }))} />
          )}
        </View>

        <Card padded style={{ alignItems: 'center', gap: 4, borderRadius: 22, paddingVertical: 18 }}>
          <AppText tone="ink3" style={{ fontSize: 14 }}>Quantity</AppText>
          <AppText numeric accessibilityLabel={`${q || '0'} ${w.unit}`} style={{ fontSize: 54, lineHeight: 58, fontFamily: font.bold, letterSpacing: -2 }}>
            {q || '0'}<AppText style={{ fontSize: 22, fontFamily: font.semibold }} tone="ink3"> {w.unit}</AppText>
          </AppText>
          <AppText tone="ink3">× ₹{w.rate} = <AppText style={{ fontSize: 20, fontFamily: font.bold }}>{formatINR(amount)}</AppText></AppText>
        </Card>

        <View accessibilityLabel="Number pad" style={styles.pad}>
          {KEYS.map((k) => (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === '⌫' ? 'Delete' : k} onPress={() => tap(k)}
              style={({ pressed }) => [styles.key, { backgroundColor: pressed ? colors.wash2 : colors.surface, boxShadow: colors.shadow }]}>
              <AppText style={{ fontSize: 24, lineHeight: 30, fontFamily: font.medium }}>{k}</AppText>
            </Pressable>
          ))}
        </View>
        {weekTotal > 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16, textAlign: 'center' }}>This week on this phone: {formatINR(Math.round(weekTotal))}</AppText> : null}
      </Screen>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, backgroundColor: colors.canvas }}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !can }} disabled={!can} onPress={save}
          style={({ pressed }) => [styles.save, {
            backgroundColor: saved ? colors.chipOkBg : qty > 0 ? colors.acc : colors.wash2, transform: [{ scale: pressed ? 0.98 : 1 }],
          }]}>
          <AppText style={{ fontSize: 17, fontFamily: font.semibold, color: saved ? colors.chipOkFg : qty > 0 ? colors.onAcc : colors.ink3 }}>
            {saved ? 'Saved on this phone' : `Save ${formatINR(amount)}`}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  key: { width: '31.5%', flexGrow: 1, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  save: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
