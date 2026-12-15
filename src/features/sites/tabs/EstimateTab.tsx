import { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useWorkspace } from '@/auth/AuthProvider';
import { useEstimate, useSaveEstimate } from '@/data/repositories/phase3Repos';
import { shareHtmlAsPdf } from '@/data/repositories/payRepos';
import { useSync } from '@/data/SyncProvider';
import { newId } from '@/data/ids';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { MeasurementCategory } from '@shared/types';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Banner, Screen } from '@/components/Chrome';
import { Card, EmptyState, ListGroup, ListRow } from '@/components/Surfaces';
import { calculateMeasurementTotals, newCategory, parseCategories, quotationHtml, unitLabel } from '../estimate';
import { CategorySheet, fmtQty as fmt, num } from '../CategorySheet';
import type { SiteRow } from '../logic';
import { AiMeasureSheet } from '../AiMeasureSheet';


/** Estimate — the "Site estimate" artboard: work → area × rate, discount, GST, quote. */
export function EstimateTab({ site }: { site: SiteRow }) {
  const ws = useWorkspace();
  const { colors } = useTheme();
  const { online } = useSync();
  const q = useEstimate(site.id);
  const save = useSaveEstimate(site.id);
  const [cats, setCats] = useState<MeasurementCategory[]>([]);
  const [discount, setDiscount] = useState('0');
  const [tax, setTax] = useState('0');
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<MeasurementCategory | null>(null);
  const [ai, setAi] = useState(false);

  useEffect(() => {
    if (q.data === undefined || dirty) return;
    setCats(parseCategories(q.data));
    setDiscount(String(q.data?.discount_amount ?? 0));
    setTax(String(q.data?.tax_percent ?? 18));
  }, [q.data]); // reload from the server only while there are no unsaved edits

  const e = useMemo(() => calculateMeasurementTotals({ categories: cats, discount_amount: num(discount), tax_percent: num(tax) }), [cats, discount, tax]);

  const persist = (syncBudget = false) => save.mutate({ existing: q.data ?? null, categories: e.categories, discount: e.discount_amount, tax: e.tax_percent, syncBudget }, {
    onSuccess: () => { setDirty(false); if (syncBudget) Alert.alert('Budget updated', `Site budget is now ${formatINR(e.final_estimate_total)}.`); },
    onError: (err) => Alert.alert("Couldn't save the estimate", (err as Error).message),
  });

  const syncBudget = () => Alert.alert('Use this as the site budget?',
    `The site budget changes from ${formatINR(Number(site.total_budget || 0))} to ${formatINR(e.final_estimate_total)}. Budget-used % and profit use the new figure.`,
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Update budget', onPress: () => persist(true) }]);

  const send = () => shareHtmlAsPdf(quotationHtml(site, e, {
    name: ws.org?.name ?? ws.displayName, gstin: ws.profile?.gstin ?? ws.profile?.gst_number, phone: ws.org?.phone_number, address: ws.org?.address, tagline: ws.profile?.tagline,
  }, `Q-${site.site_name.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`), `Quotation · ${site.site_name}`)
    .catch((err) => Alert.alert("Couldn't make the quotation", (err as Error).message));

  const update = (c: MeasurementCategory) => { setCats((list) => list.map((x) => (x.id === c.id ? c : x))); setDirty(true); };
  const remove = (id: string) => { setCats((list) => list.filter((x) => x.id !== id)); setDirty(true); };
  const add = () => { const c = newCategory('New work', newId('cat')); setCats((l) => [...l, c]); setDirty(true); setEditing(c); };

  if (q.isPending) return <EmptyState title="Loading…" />;

  const kv = (k: string, v: string, bold = false) => (
    <View style={[styles.kv, { borderBottomColor: colors.rowLine }]}>
      <AppText tone={bold ? 'ink' : 'ink2'} style={{ fontSize: bold ? 15 : 14, fontFamily: bold ? font.semibold : font.regular }}>{k}</AppText>
      <AppText numeric style={{ fontSize: bold ? 20 : 14, fontFamily: font.semibold }}>{v}</AppText>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 24 }}>
        {!online ? <Banner>Needs internet to save estimates.</Banner> : null}
        {q.data?.synced_to_budget_amount != null ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Budget last set from this estimate: {formatINR(Number(q.data.synced_to_budget_amount))}</AppText>
        ) : null}
        <View style={{ flexDirection: 'row', paddingHorizontal: 16, gap: 8 }}>
          <Button title="Work" icon="plus" variant="secondary" compact onPress={add} />
          <Button title="Measure from photo" icon="camera" variant="secondary" compact onPress={() => setAi(true)} />
        </View>
        {e.categories.length === 0 ? <EmptyState title="No estimate yet" body="Add the work (interior, exterior, grills…) with area and rate." /> : (
          <ListGroup>
            {e.categories.map((c) => (
              <ListRow key={c.id} title={c.name} onPress={() => setEditing(c)}
                subtitle={`${fmt(c.total_sqft)} ${unitLabel(c)} × ${formatINR(c.rate_per_sqft)}${c.specification ? ` · ${c.specification}` : ''}`}
                right={<AppText variant="title3" numeric>{formatINR(c.subtotal_amount)}</AppText>} />
            ))}
          </ListGroup>
        )}
        <Card>
          <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {kv('Total area', `${fmt(e.total_area_sqft)} sq ft`)}
            {kv('Gross', formatINR(e.gross_amount))}
            <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 8 }}>
              <View style={{ flex: 1 }}><Field label="Discount (₹)" value={discount} onChangeText={(v) => { setDiscount(v); setDirty(true); }} keyboardType="number-pad" /></View>
              <View style={{ flex: 1 }}><Field label="GST %" value={tax} onChangeText={(v) => { setTax(v); setDirty(true); }} keyboardType="decimal-pad" /></View>
            </View>
            {e.tax_percent ? kv(`GST ${e.tax_percent}%`, formatINR(e.tax_amount)) : null}
            {kv('Quote total', formatINR(e.final_estimate_total), true)}
          </View>
        </Card>
        {dirty ? <View style={{ paddingHorizontal: 16 }}><Button title="Save estimate" onPress={() => persist(false)} loading={save.isPending} disabled={!online} /></View> : null}
      </Screen>
      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <Button title="Sync to budget" variant="secondary" style={{ flex: 1 }} disabled={!online || e.final_estimate_total <= 0} onPress={syncBudget} />
        <Button title="Send quotation" icon="share" style={{ flex: 1.3 }} disabled={e.categories.length === 0} onPress={send} />
      </View>
      <CategorySheet cat={editing} onClose={() => setEditing(null)} onSave={(c) => { update(c); setEditing(null); }}
        onDelete={(id) => { remove(id); setEditing(null); }} />
      <AiMeasureSheet visible={ai} onClose={() => setAi(false)} onAdd={(c) => { setCats((l) => [...l, ...c]); setDirty(true); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 9, borderBottomWidth: 1 },
  foot: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, borderTopWidth: 1 },
});
