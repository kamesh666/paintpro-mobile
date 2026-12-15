import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWorkspace } from '@/auth/AuthProvider';
import { shareHtmlAsPdf } from '@/data/repositories/payRepos';
import { newId } from '@/data/ids';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { MeasurementCategory } from '@shared/types';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Card, EmptyState, ListGroup, ListRow } from '@/components/Surfaces';
import { newCategory, quotationHtml, unitLabel } from '@/features/sites/estimate';
import { CategorySheet, fmtQty, num } from '@/features/sites/CategorySheet';
import { AiMeasureSheet } from '@/features/sites/AiMeasureSheet';
import { quickTotals, useQuickEstimates, type QuickEstimate } from '@/features/estimates/quickEstimates';

/** Common painting work, so a quote starts with a tap instead of typing. Rates are starting points to edit. */
const PRESETS: { name: string; spec: string; rate: number }[] = [
  { name: 'Interior painting', spec: 'Putty, primer, 2 coats emulsion', rate: 22 },
  { name: 'Exterior painting', spec: 'Primer, 2 coats exterior emulsion', rate: 26 },
  { name: 'Ceiling', spec: '2 coats ceiling white', rate: 12 },
  { name: 'Texture wall', spec: 'Texture finish', rate: 65 },
  { name: 'Grills and gates', spec: 'Red oxide, 2 coats enamel', rate: 18 },
  { name: 'Wood polish', spec: 'Sanding, sealer, PU', rate: 95 },
];

/** One standalone estimate: client, work × rate, discount, GST, then share the quotation PDF. Changes save as you type. */
export default function EstimateEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ws = useWorkspace();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { list, save, remove, duplicate } = useQuickEstimates();
  const stored = list.find((e) => e.id === id);
  const [draft, setDraft] = useState<QuickEstimate | null>(stored ?? null);
  const [discount, setDiscount] = useState(String(stored?.discount ?? 0));
  const [tax, setTax] = useState(String(stored?.tax ?? 18));
  const [editing, setEditing] = useState<MeasurementCategory | null>(null);
  const [ai, setAi] = useState(false);

  // Save every change on the phone, so nothing is lost if the app closes. Opening alone saves nothing.
  const opened = useRef(true);
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
    if (opened.current) { opened.current = false; return; }
    if (draft) save(draft);
  }, [draft, save]);
  // A new estimate left with no client and no work isn't kept.
  useEffect(() => () => {
    const d = latest.current;
    if (d && !d.client.trim() && d.categories.length === 0 && !d.phone.trim() && !d.place.trim()) remove(d.id);
  }, [remove]);

  const totals = useMemo(() => (draft ? quickTotals(draft) : null), [draft]);
  if (!draft || !totals) return <Screen><ScreenHeader back="Estimation" title="Estimate" /><EmptyState title="This estimate was deleted" /></Screen>;

  const set = (patch: Partial<QuickEstimate>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setCats = (fn: (c: MeasurementCategory[]) => MeasurementCategory[]) => setDraft((d) => (d ? { ...d, categories: fn(d.categories) } : d));
  const addPreset = (p: (typeof PRESETS)[number]) => {
    const c = { ...newCategory(p.name, newId('cat')), specification: p.spec, rate_per_sqft: p.rate };
    setCats((l) => [...l, c]);
    setEditing(c);
  };

  const send = () => {
    if (!draft.client.trim()) { Alert.alert('Add the client name', 'It goes on the quotation.'); return; }
    shareHtmlAsPdf(quotationHtml(
      { client_name: draft.client.trim(), site_name: draft.place.trim(), phone: draft.phone.trim() },
      totals,
      { name: ws.org?.name ?? ws.displayName, gstin: ws.profile?.gstin ?? ws.profile?.gst_number, phone: ws.org?.phone_number, address: ws.org?.address, tagline: ws.profile?.tagline },
      draft.number,
    ), `Quotation ${draft.number} · ${draft.client.trim()}`).catch((err) => Alert.alert("Couldn't make the quotation", (err as Error).message));
  };

  const more = () => Alert.alert(draft.number, undefined, [
    { text: 'Duplicate', onPress: () => { const c = duplicate(draft.id); if (c) router.replace({ pathname: '/more/estimates/[id]', params: { id: c.id } }); } },
    { text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete this estimate?', "It's only on this phone, so it can't be brought back.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { router.back(); remove(draft.id); } },
    ]) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const kv = (k: string, v: string, bold = false) => (
    <View style={[styles.kv, { borderBottomColor: colors.rowLine }]}>
      <AppText tone={bold ? 'ink' : 'ink3'} style={{ fontFamily: bold ? font.semibold : font.regular }}>{k}</AppText>
      <AppText numeric style={{ fontSize: bold ? 20 : 15, fontFamily: bold ? font.bold : font.semibold }}>{v}</AppText>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Screen contentGap={14}>
        <ScreenHeader back="Estimation" title={draft.client.trim() || 'New estimate'} subtitle={draft.number}
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="More actions" onPress={more} hitSlop={8}
              style={[styles.round, { backgroundColor: colors.wash2 }]}>
              <AppText style={{ fontSize: 18, lineHeight: 20, fontFamily: font.bold }}>⋯</AppText>
            </Pressable>
          } />

        <Card padded style={{ gap: 12 }}>
          <Field label="Client name" value={draft.client} onChangeText={(v) => set({ client: v })} placeholder="Mr. Kumar" autoCapitalize="words" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="Phone" value={draft.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" placeholder="98xxxxxxxx" /></View>
            <View style={{ flex: 1.3 }}><Field label="Place" value={draft.place} onChangeText={(v) => set({ place: v })} placeholder="3BHK, Anna Nagar" /></View>
          </View>
        </Card>

        <View style={{ gap: 8 }}>
          <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 20 }}>Work</AppText>
          {draft.categories.length > 0 ? (
            <ListGroup>
              {totals.categories.map((c) => (
                <ListRow key={c.id} title={c.name} onPress={() => setEditing(draft.categories.find((x) => x.id === c.id) ?? c)}
                  subtitle={`${fmtQty(c.total_sqft)} ${unitLabel(c)} × ${formatINR(c.rate_per_sqft)}${c.specification ? ` · ${c.specification}` : ''}`}
                  right={<AppText variant="title3" numeric>{formatINR(c.subtotal_amount)}</AppText>} />
              ))}
            </ListGroup>
          ) : null}
          <View style={styles.presets}>
            {PRESETS.map((p) => (
              <Pressable key={p.name} accessibilityRole="button" accessibilityLabel={`Add ${p.name}`} onPress={() => addPreset(p)}
                style={({ pressed }) => [styles.preset, { borderColor: colors.line, backgroundColor: pressed ? colors.wash : colors.surface }]}>
                <AppText variant="label" tone="ink">+ {p.name}</AppText>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={() => addPreset({ name: 'Other work', spec: '', rate: 0 })}
              style={({ pressed }) => [styles.preset, { borderColor: colors.line, backgroundColor: pressed ? colors.wash : colors.surface }]}>
              <AppText variant="label" tone="acc">+ Other</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setAi(true)}
              style={({ pressed }) => [styles.preset, { borderColor: colors.line, backgroundColor: pressed ? colors.wash : colors.surface }]}>
              <AppText variant="label" tone="acc">Measure from photo</AppText>
            </Pressable>
          </View>
        </View>

        <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {kv('Total area', `${fmtQty(totals.total_area_sqft)} sq ft`)}
          {kv('Gross', formatINR(totals.gross_amount))}
          <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 10 }}>
            <View style={{ flex: 1 }}><Field label="Discount (₹)" value={discount} keyboardType="number-pad"
              onChangeText={(v) => { setDiscount(v); set({ discount: num(v) }); }} /></View>
            <View style={{ flex: 1 }}><Field label="GST %" value={tax} keyboardType="decimal-pad"
              onChangeText={(v) => { setTax(v); set({ tax: num(v) }); }} /></View>
          </View>
          {totals.tax_percent ? kv(`GST ${totals.tax_percent}%`, formatINR(totals.tax_amount)) : null}
          {kv('Quote total', formatINR(totals.final_estimate_total), true)}
        </Card>
      </Screen>

      <View style={[styles.foot, { paddingBottom: insets.bottom + 12, backgroundColor: colors.glass, borderTopColor: colors.line }]}>
        <Button title="Send quotation" icon="share" full disabled={draft.categories.length === 0} onPress={send} />
      </View>

      <CategorySheet cat={editing} onClose={() => setEditing(null)}
        onSave={(c) => { setCats((l) => l.map((x) => (x.id === c.id ? c : x))); setEditing(null); }}
        onDelete={(cid) => { setCats((l) => l.filter((x) => x.id !== cid)); setEditing(null); }} />
      <AiMeasureSheet visible={ai} onClose={() => setAi(false)} onAdd={(c) => setCats((l) => [...l, ...c])} />
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  preset: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, justifyContent: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  foot: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
