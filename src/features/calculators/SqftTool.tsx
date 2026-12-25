import { useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { newId } from '@/data/ids';
import { useTheme } from '@/theme/ThemeProvider';
import { font, gradient } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { PillButton } from '@/components/Blocks';
import { Card } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { useRole } from '@/auth/AuthProvider';
import { FACTORS, KIND_LABEL, OPENING_PRESETS, TOTAL_ROWS, itemArea, newItem, newOpening, openingArea, sqftSummary, sqftTotals, type Opening, type SqftItem, type SqftKind } from './sqft';
import { SendToEstimate } from './SendToEstimate';

const ft = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const KINDS: { kind: SqftKind; icon: IconName }[] = [
  { kind: 'room', icon: 'sites' }, { kind: 'exterior', icon: 'tiles' }, { kind: 'door', icon: 'doc' },
  { kind: 'window', icon: 'grid' }, { kind: 'grill', icon: 'steel' }, { kind: 'gate', icon: 'lock' },
  { kind: 'other', icon: 'edit' },
];

/** A number box that keeps what is typed ("10." on the way to "10.5"). */
function Num({ label, value, onChange, width = 64 }: { label: string; value: number; onChange: (n: number) => void; width?: number }) {
  const { colors } = useTheme();
  const [text, setText] = useState(ft(value).replace(/,/g, ''));
  // A chip can change the value from outside; show that unless it is what is being typed.
  const shown = (Number(text) || 0) === value ? text : ft(value).replace(/,/g, '');
  return (
    <View style={{ gap: 4, alignItems: 'center' }}>
      <AppText variant="caption" style={{ fontSize: 11 }}>{label}</AppText>
      <TextInput value={shown} keyboardType="decimal-pad" selectTextOnFocus accessibilityLabel={label} maxFontSizeMultiplier={1.3}
        onChangeText={(t) => { const c = t.replace(/[^0-9.]/g, ''); setText(c); onChange(Number(c) || 0); }}
        style={[styles.num, { width, borderColor: colors.line, color: colors.ink, backgroundColor: colors.surface }]} />
    </View>
  );
}

/**
 * Sq ft calculator: add rooms, exterior walls, doors, windows, grills and gates as you measure;
 * openings are your own sizes. Totals are split by kind of work (emulsion inside and out,
 * enamel on wood and metal), and the whole measurement can go into an estimate line by line.
 */
export function SqftTool() {
  const { colors } = useTheme();
  const toast = useToast();
  const { can } = useRole();
  const [sending, setSending] = useState(false);
  const [items, setItems] = useState<SqftItem[]>(() => [newItem('room', newId('sq'), 1)]);
  const t = sqftTotals(items);

  const add = (kind: SqftKind) => setItems((xs) => [...xs, newItem(kind, newId('sq'), xs.filter((x) => x.kind === kind).length + 1)]);
  const set = (id: string, patch: Partial<SqftItem>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const share = () => Share.share({ message: sqftSummary(items) }).catch(() => toast.error('Couldn’t share the measurement'));

  const groups: [string, number][] = TOTAL_ROWS.filter(([k]) => k !== 'other' || t.other > 0).map(([k, label]) => [label, t[k]]);
  const setOpening = (it: SqftItem, oid: string, patch: Partial<Opening>) => set(it.id, { openings: it.openings.map((o) => (o.id === oid ? { ...o, ...patch } : o)) });
  const addOpening = (it: SqftItem, p: (typeof OPENING_PRESETS)[number]) => set(it.id, { openings: [...it.openings, newOpening(newId('op'), p)] });

  return (
    <>
      <View accessible accessibilityLabel={`${ft(t.total)} square feet in all`} style={[styles.hero, { backgroundImage: gradient.slate, boxShadow: '0px 14px 30px rgba(0,0,0,0.18)' }]}>
        <AppText variant="label" style={{ color: 'rgba(255,255,255,0.9)', fontSize: 14 }}>{items.length} {items.length === 1 ? 'item' : 'items'} measured</AppText>
        <AppText numeric style={{ color: '#FFFFFF', fontSize: 46, lineHeight: 50, fontFamily: font.bold, letterSpacing: -1.6 }}>{ft(t.total)}</AppText>
        <AppText style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14 }}>sq ft to paint</AppText>
      </View>

      <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {groups.map(([k, v], i) => (
          <View key={k} style={[styles.out, i < groups.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }]}>
            <AppText tone={v ? 'ink2' : 'ink3'}>{k}</AppText>
            <AppText numeric style={{ fontFamily: font.bold, color: v ? colors.ink : colors.ink3 }}>{ft(v)} sq ft</AppText>
          </View>
        ))}
      </Card>

      {items.map((it) => {
        const a = itemArea(it);
        const opening = it.kind === 'room' || it.kind === 'exterior';
        const factors = FACTORS[it.kind];
        return (
          <Card key={it.id} padded style={{ gap: 12, borderRadius: 20 }}>
            <View style={styles.head}>
              <TextInput value={it.name} onChangeText={(v) => set(it.id, { name: v })} accessibilityLabel="Name" maxFontSizeMultiplier={1.3}
                style={{ flex: 1, fontSize: 17, fontFamily: font.semibold, color: colors.ink, paddingVertical: 4 }} />
              <AppText numeric variant="bodyMedium" style={{ color: colors.accInk }}>{ft(a.total)} sq ft</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${it.name}`} hitSlop={10} onPress={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}>
                <AppText tone="ink3" style={{ fontSize: 20 }}>×</AppText>
              </Pressable>
            </View>

            <View style={styles.dims}>
              {it.kind === 'room' ? (
                <>
                  <Num label="Length ft" value={it.l} onChange={(n) => set(it.id, { l: n })} />
                  <Num label="Width ft" value={it.w} onChange={(n) => set(it.id, { w: n })} />
                  <Num label="Height ft" value={it.h} onChange={(n) => set(it.id, { h: n })} />
                </>
              ) : (
                <>
                  <Num label={it.kind === 'exterior' ? 'Length ft' : 'Width ft'} value={it.l} onChange={(n) => set(it.id, { l: n })} />
                  <Num label="Height ft" value={it.w} onChange={(n) => set(it.id, { w: n })} />
                </>
              )}
              <Num label="How many" value={it.count} onChange={(n) => set(it.id, { count: Math.round(n) })} width={56} />
            </View>

            {opening ? (
              <View style={{ gap: 10 }}>
                {it.kind === 'room' ? (
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: it.ceiling }} onPress={() => set(it.id, { ceiling: !it.ceiling })} style={styles.check}>
                    <View style={[styles.box, { borderColor: it.ceiling ? colors.acc : colors.line2, backgroundColor: it.ceiling ? colors.acc : 'transparent' }]}>
                      {it.ceiling ? <Icon name="check" size={14} color={colors.onAcc} strokeWidth={3} /> : null}
                    </View>
                    <AppText>Paint the ceiling ({ft(it.l * it.w)} sq ft)</AppText>
                  </Pressable>
                ) : null}
                <AppText variant="label" tone="ink3">Openings taken off · {ft(openingArea(it))} sq ft{it.count > 1 ? ' each' : ''}</AppText>
                {it.openings.map((o) => (
                  <View key={o.id} style={[styles.opening, { backgroundColor: colors.wash }]}>
                    <TextInput value={o.label} onChangeText={(v) => setOpening(it, o.id, { label: v })} placeholder="Opening" placeholderTextColor={colors.ink3}
                      accessibilityLabel="Opening name" maxFontSizeMultiplier={1.3} style={{ flex: 1, minWidth: 80, fontSize: 15, color: colors.ink, fontFamily: font.medium }} />
                    <Num label="W ft" value={o.w} onChange={(n) => setOpening(it, o.id, { w: n })} width={52} />
                    <Num label="H ft" value={o.h} onChange={(n) => setOpening(it, o.id, { h: n })} width={52} />
                    <Num label="No." value={o.count} onChange={(n) => setOpening(it, o.id, { count: Math.round(n) })} width={44} />
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${o.label || 'opening'}`} hitSlop={10}
                      onPress={() => set(it.id, { openings: it.openings.filter((x) => x.id !== o.id) })} style={{ alignSelf: 'center', paddingTop: 14 }}>
                      <AppText tone="ink3" style={{ fontSize: 18 }}>×</AppText>
                    </Pressable>
                  </View>
                ))}
                <View style={styles.chips}>
                  {OPENING_PRESETS.map((p) => (
                    <Pressable key={p.label} accessibilityRole="button" accessibilityLabel={`Add ${p.label} ${p.w} by ${p.h} feet`} onPress={() => addOpening(it, p)}
                      style={[styles.chip, { backgroundColor: colors.tile }]}>
                      <AppText variant="label" tone="ink">+ {p.label} {ft(p.w)}×{ft(p.h)}</AppText>
                    </Pressable>
                  ))}
                  <Pressable accessibilityRole="button" accessibilityLabel="Add an opening of your own size" onPress={() => addOpening(it, { label: '', w: 0, h: 0 })}
                    style={[styles.chip, { backgroundColor: colors.tile }]}>
                    <AppText variant="label" tone="ink">+ Own size</AppText>
                  </Pressable>
                </View>
                <AppText variant="caption">
                  {it.kind === 'room' ? `Walls ${ft(a.walls)}${it.ceiling ? ` · ceiling ${ft(a.ceiling)}` : ''}` : `Wall ${ft(a.exterior)}`}
                  {a.deducted ? ` · ${ft(a.deducted)} taken off` : ''}
                </AppText>
              </View>
            ) : factors ? (
              <View style={{ gap: 8 }}>
                <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Painting factor">
                  {factors.map((f) => {
                    const on = f.value === it.factor;
                    return (
                      <Pressable key={f.label} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set(it.id, { factor: f.value })}
                        style={[styles.chip, { backgroundColor: on ? colors.cta : colors.tile }]}>
                        <AppText variant="label" style={{ color: on ? colors.onCta : colors.ink }}>{f.label} ×{f.value}</AppText>
                      </Pressable>
                    );
                  })}
                  <Num label="Factor" value={it.factor} onChange={(n) => set(it.id, { factor: n })} width={56} />
                </View>
                <AppText variant="caption">{ft(it.l)} × {ft(it.w)}{it.count > 1 ? ` × ${it.count}` : ''} × {ft(it.factor)} for both sides and edges</AppText>
              </View>
            ) : null}
          </Card>
        );
      })}

      <View style={{ paddingHorizontal: 16, gap: 8 }}>
        <AppText variant="section" tone="ink3">Add</AppText>
        <View style={styles.adds}>
          {KINDS.map((k) => (
            <Pressable key={k.kind} accessibilityRole="button" accessibilityLabel={`Add ${KIND_LABEL[k.kind]}`} onPress={() => add(k.kind)}
              style={({ pressed }) => [styles.add, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
              <Icon name={k.icon} size={20} color={colors.accInk} strokeWidth={2} />
              <AppText variant="label" tone="ink">{KIND_LABEL[k.kind]}</AppText>
            </Pressable>
          ))}
        </View>
        <AppText variant="caption">
          Openings are taken off walls at the size you give. Factors are the usual ones for painting both sides; change them to how you measure.
        </AppText>
      </View>

      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        {can('clientPayments.manage') ? <PillButton title="Send to estimate" icon="estimate" onPress={() => setSending(true)} disabled={!t.total} /> : null}
        <PillButton title="Share measurement" icon="share" outline onPress={share} disabled={!items.length} />
      </View>
      {sending ? <SendToEstimate items={items} visible onClose={() => setSending(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: 16, padding: 22, borderRadius: 24, gap: 4 },
  out: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dims: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
  num: { height: 42, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, textAlign: 'center', fontFamily: font.bold, fontSize: 16 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  chip: { paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center' },
  opening: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8, padding: 10, borderRadius: 14 },
  adds: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  add: { width: '31%', flexGrow: 1, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
