import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { newId } from '@/data/ids';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { MeasurementCategory, MeasurementItem } from '@shared/types';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { Segmented } from '@/components/Chrome';
import { calculateMeasurementTotals, unitLabel } from './estimate';

/** Typed money/area: strips commas, ₹ and spaces. */
export const num = (s: string) => Number(s.replace(/[,₹\s]/g, '')) || 0;
export const fmtQty = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmt = fmtQty;

/** One line of work in an estimate: name, rate, total area or room-by-room. Used by site and standalone estimates. */
type Props = { cat: MeasurementCategory | null; onClose: () => void; onSave: (c: MeasurementCategory) => void; onDelete: (id: string) => void };

export function CategorySheet(props: Props) {
  // Keyed so each opening starts from the work that was tapped.
  if (!props.cat) return <Sheet visible={false} onClose={props.onClose}><View /></Sheet>;
  return <WorkSheet key={props.cat.id} {...props} cat={props.cat} />;
}

function WorkSheet({ cat, onClose, onSave, onDelete }: Props & { cat: MeasurementCategory }) {
  const [c, setC] = useState<MeasurementCategory>(cat);
  const set = (patch: Partial<MeasurementCategory>) => setC({ ...c, ...patch });
  const setItem = (id: string, patch: Partial<MeasurementItem>) => set({ items: c.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const total = calculateMeasurementTotals({ categories: [c] }).categories[0];

  return (
    <Sheet visible onClose={onClose} title="Work">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <Field label="Name" value={c.name} onChangeText={(v) => set({ name: v })} />
        <Field label="What's included" value={c.specification ?? ''} onChangeText={(v) => set({ specification: v })} placeholder="e.g. Putty, primer, 2 coats" />
        <Field label={`Rate per ${unitLabel(c)} (₹)`} value={String(c.rate_per_sqft || '')} onChangeText={(v) => set({ rate_per_sqft: num(v) })} keyboardType="decimal-pad" />
        <Segmented label="How to measure" value={c.mode === 'detailed' ? 'detailed' : 'summary'} onChange={(m) => set({ mode: m })}
          options={[{ value: 'summary', label: 'Total area' }, { value: 'detailed', label: 'Room by room' }]} />
        {c.mode !== 'detailed' ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label={`Area (${unitLabel(c)})`} value={String(c.summary_area_sqft || '')} onChangeText={(v) => set({ summary_area_sqft: num(v) })} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="× Multiplier" value={String(c.multiplier_factor ?? 1)} onChangeText={(v) => set({ multiplier_factor: num(v) || 1 })} keyboardType="decimal-pad" /></View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {c.items.map((it) => (
              <View key={it.id} style={{ gap: 6, paddingBottom: 8 }}>
                <Field label="Room / surface" value={it.name} onChangeText={(v) => setItem(it.id, { name: v })} />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {([['L ft', 'length_ft'], ['H ft', 'height_ft'], ['Qty', 'quantity'], ['Sides', 'sides_multiplier'], ['− sqft', 'deduction_sqft']] as const).map(([l, k]) => (
                    <View key={k} style={{ flex: 1 }}><Field label={l} value={String(it[k] ?? '')} onChangeText={(v) => setItem(it.id, { [k]: num(v) })} keyboardType="decimal-pad" /></View>
                  ))}
                </View>
                <Pressable onPress={() => set({ items: c.items.filter((i) => i.id !== it.id) })} accessibilityRole="button" hitSlop={8}>
                  <AppText variant="caption" tone="bad">Remove {it.name || 'room'}</AppText>
                </Pressable>
              </View>
            ))}
            <Button title="Add room" variant="secondary" compact onPress={() => set({ items: [...c.items, {
              id: newId('item'), category_id: c.id, name: '', length_ft: 0, height_ft: 10, quantity: 1, sides_multiplier: 1, deduction_sqft: 0, net_sqft: 0 }] })} />
          </View>
        )}
        <AppText variant="title3">= {fmt(total.total_sqft)} {unitLabel(c)} · {formatINR(total.subtotal_amount)}</AppText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Remove" variant="ghost" onPress={() => onDelete(c.id)} />
          <Button title="Done" style={{ flex: 1 }} onPress={() => onSave(c)} />
        </View>
      </ScrollView>
    </Sheet>
  );
}
