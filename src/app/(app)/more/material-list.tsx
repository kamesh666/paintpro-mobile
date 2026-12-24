import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { format, parseISO } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { useSites } from '@/data/repositories/sitesRepo';
import { useEstimate } from '@/data/repositories/phase3Repos';
import { useAddMaterial } from '@/data/repositories/siteRepos';
import { newId } from '@/data/ids';
import { KIT_UNITS, linesToKit, listText, materialUnit, qtyText, scaleKit, type Kit, type KitUnit, type ListLine, type SentList } from '@/features/materials/kits';
import { useKits } from '@/features/materials/kitStore';
import { whatsappLink } from '@/features/sites/location';
import type { SiteRow } from '@/features/sites/logic';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { FilterChips, OptionRow } from '@/components/Controls';
import { ActionBar, NavBar, Screen } from '@/components/Chrome';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/Blocks';
import { Sheet } from '@/components/Sheet';
import { Card, EmptyState, SectionTitle } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const BLANK = '__blank';
const num = (t: string) => { const n = Number(t.replace(/,/g, '').replace('½', '.5').replace('¼', '.25')); return Number.isFinite(n) ? n : 0; };
const nextUnit = (u: KitUnit) => KIT_UNITS[(KIT_UNITS.indexOf(u) + 1) % KIT_UNITS.length];

/**
 * Material list: pick a project and a saved kit, size it to the job, change what you need,
 * and send it on WhatsApp. Sent lists stay under the project so arrivals can be ticked off
 * into its Materials. Kits are kept on this phone.
 */
export default function MaterialListScreen() {
  const params = useLocalSearchParams<{ site?: string }>();
  const sites = useSites();
  const ongoing = useMemo(() => (sites.data ?? []).filter((s) => s.status === 'Ongoing' || s.id === params.site), [sites.data, params.site]);
  const [siteId, setSiteId] = useState<string | null>(params.site ?? null);
  const site = ongoing.find((s) => s.id === siteId) ?? ongoing[0] ?? null;

  if (!site) {
    return (
      <Screen>
        <NavBar title="Material list" />
        {sites.isPending ? <ListSkeleton rows={4} label="Loading projects" /> : <EmptyState title="No ongoing projects" body="A material list is written for an ongoing project." />}
      </Screen>
    );
  }
  // Keyed by project so its area and lines start fresh when the project changes.
  return <ListForm key={site.id} site={site} sites={ongoing} onSite={setSiteId} lockSite={!!params.site} />;
}

function ListForm({ site, sites, onSite, lockSite }: { site: SiteRow; sites: SiteRow[]; onSite: (id: string) => void; lockSite: boolean }) {
  const { colors } = useTheme();
  const ws = useWorkspace();
  const { can } = useRole();
  const toast = useToast();
  const store = useKits();
  const estimate = useEstimate(site.id);
  const estSqft = Number(estimate.data?.total_area_sqft) || null;

  const [kitId, setKitId] = useState<string>(store.kits[0]?.id ?? BLANK);
  const kit = store.kits.find((k) => k.id === kitId) ?? null;
  const [sqftText, setSqftText] = useState(estSqft ? String(Math.round(estSqft)) : '');
  const sqft = num(sqftText) || null;
  const [lines, setLines] = useState<ListLine[]>(() => (kit ? scaleKit(kit, sqft) : []));
  const [note, setNote] = useState('');
  // What is being typed in each quantity box ("1." on the way to "1.5"); a scaled value replaces it.
  const [qtyDraft, setQtyDraft] = useState<Record<string, string>>({});
  const qtyShown = (l: ListLine) => { const d = qtyDraft[l.key]; return d !== undefined && num(d) === l.qty ? d : qtyText(l.qty); };
  const [savingKit, setSavingKit] = useState(false);
  const [arriving, setArriving] = useState<SentList | null>(null);
  // The estimate can load after the screen opens: fill the area once, if nothing was typed.
  const [estFilled, setEstFilled] = useState(!!estSqft);
  if (!estFilled && estSqft) {
    setEstFilled(true);
    if (!sqftText) { setSqftText(String(Math.round(estSqft))); if (kit) setLines(scaleKit(kit, estSqft)); }
  }

  const pickKit = (id: string) => {
    setKitId(id);
    const k = store.kits.find((x) => x.id === id);
    setLines(k ? scaleKit(k, sqft) : []);
  };
  const changeSqft = (t: string) => {
    setSqftText(t.replace(/[^0-9.]/g, ''));
    if (kit) setLines(scaleKit(kit, num(t) || null));
  };
  const setLine = (key: string, patch: Partial<ListLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, { key: newId('ln'), name: '', qty: 1, unit: 'Nos', perArea: false, category: 'Other' }]);

  const ready = lines.filter((l) => l.name.trim() && l.qty > 0);
  const today = format(new Date(), 'yyyy-MM-dd');
  const send = () => {
    if (!ready.length) return toast.error('Add at least one item');
    const text = listText({ siteName: site.site_name, date: today, lines: ready, note, by: ws.displayName || null, business: ws.org?.name });
    Linking.openURL(whatsappLink(text))
      .then(() => {
        store.addList({ siteId: site.id, kitName: kit?.name ?? 'Own list', date: today, sqft, note: note.trim(), lines: ready.map((l) => ({ ...l, arrived: false })) });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      })
      .catch(() => toast.error('Couldn’t open WhatsApp'));
  };

  const scaleNote = !kit ? null
    : !kit.baseSqft ? 'This kit has no job size, so quantities are as written. Save it with a size to have them worked out.'
      : sqft ? `Kit is for ${kit.baseSqft.toLocaleString('en-IN')} sq ft · paint, putty and primer ×${(sqft / kit.baseSqft).toFixed(2)}`
        : `Kit is for ${kit.baseSqft.toLocaleString('en-IN')} sq ft. Enter this job’s area to size it.`;
  const sent = store.lists.filter((l) => l.siteId === site.id);

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Screen contentGap={16}>
        <NavBar title="Material list" />
        <View style={{ paddingHorizontal: 16, gap: 4 }}>
          <AppText variant="caption">{format(new Date(), 'EEEE, d MMM')}</AppText>
          <AppText accessibilityRole="header" style={{ fontSize: 26, lineHeight: 32, fontFamily: font.bold, letterSpacing: -0.6 }}>{site.site_name}</AppText>
        </View>

        {sites.length > 1 && !lockSite ? (
          <FilterChips label="Project" value={site.id} onChange={onSite} options={sites.map((s) => ({ value: s.id, label: s.site_name }))} />
        ) : null}
        <FilterChips label="Kit" value={kitId} onChange={pickKit} options={[...store.kits.map((k) => ({ value: k.id, label: k.name })), { value: BLANK, label: 'Blank list' }]} />

        <Card padded style={{ gap: 8, borderRadius: 18 }}>
          <View style={styles.row}>
            <AppText style={{ flex: 1 }}>Job size</AppText>
            <TextInput value={sqftText} onChangeText={changeSqft} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.ink3}
              accessibilityLabel="Job size in square feet" maxFontSizeMultiplier={1.3}
              style={[styles.sqft, { borderColor: colors.line, color: colors.ink, backgroundColor: colors.surface }]} />
            <AppText variant="caption">sq ft</AppText>
          </View>
          {estSqft ? <AppText variant="caption">Estimate: {Math.round(estSqft).toLocaleString('en-IN')} sq ft</AppText> : null}
          {scaleNote ? <AppText variant="caption">{scaleNote}</AppText> : null}
        </Card>

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          <AppText variant="section" tone="ink3">{ready.length} {ready.length === 1 ? 'item' : 'items'}</AppText>
          {lines.map((l, i) => (
            <View key={l.key} style={[styles.line, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
              <AppText variant="caption" numeric style={{ width: 20 }}>{i + 1}</AppText>
              <TextInput value={l.name} onChangeText={(t) => setLine(l.key, { name: t })} placeholder="Item" placeholderTextColor={colors.ink3}
                accessibilityLabel={`Item ${i + 1}`} maxFontSizeMultiplier={1.3} style={[styles.name, { color: colors.ink }]} />
              <TextInput value={qtyShown(l)} onChangeText={(t) => { setQtyDraft((d) => ({ ...d, [l.key]: t })); setLine(l.key, { qty: num(t) }); }} keyboardType="decimal-pad" selectTextOnFocus
                accessibilityLabel={`Quantity of ${l.name || `item ${i + 1}`}`} maxFontSizeMultiplier={1.3}
                style={[styles.qty, { borderColor: colors.line, color: colors.ink }]} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Unit ${l.unit}, tap to change`} hitSlop={6}
                onPress={() => setLine(l.key, { unit: nextUnit(l.unit), perArea: nextUnit(l.unit) === 'L' || nextUnit(l.unit) === 'Kg' })}
                style={[styles.unit, { backgroundColor: colors.tile }]}>
                <AppText variant="label" tone="ink">{l.unit}</AppText>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${l.name || `item ${i + 1}`}`} hitSlop={10}
                onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                <AppText tone="ink3" style={{ fontSize: 18 }}>×</AppText>
              </Pressable>
            </View>
          ))}
          <Pressable accessibilityRole="button" onPress={addLine} style={[styles.add, { borderColor: colors.line }]}>
            <Icon name="plus" size={16} color={colors.accInk} strokeWidth={2.4} />
            <AppText variant="bodyMedium" style={{ color: colors.accInk }}>Add item</AppText>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <Field label="Note" value={note} onChangeText={setNote} placeholder="e.g. Send by 9 am, Asian Paints only" />
        </View>

        {sent.length ? (
          <>
            <SectionTitle title="Sent lists" />
            {sent.map((l) => {
              const got = l.lines.filter((x) => x.arrived).length;
              const all = got === l.lines.length;
              return (
                <Pressable key={l.id} accessibilityRole="button" disabled={all || !can('field.add')} onPress={() => setArriving(l)}
                  accessibilityLabel={`${l.kitName}, sent ${format(parseISO(l.sentAt), 'd MMM')}, ${got} of ${l.lines.length} arrived${all ? '' : '. Tap to tick off what arrived'}`}
                  style={[styles.sent, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="bodyMedium">{l.kitName} · {format(parseISO(l.sentAt), 'd MMM, HH:mm')}</AppText>
                    <AppText variant="caption">{all ? 'All arrived · in Materials' : `${got} of ${l.lines.length} arrived`}</AppText>
                  </View>
                  {all ? <Icon name="check" size={20} color={colors.chipOkFg} strokeWidth={2.4} />
                    : can('field.add') ? <AppText variant="bodyMedium" style={{ color: colors.accInk }}>Arrived</AppText> : null}
                </Pressable>
              );
            })}
          </>
        ) : null}
      </Screen>

      <ActionBar>
        <View style={{ flexDirection: 'row', gap: 10, flex: 1 }}>
          <PillButton title="Save as kit" outline flex onPress={() => setSavingKit(true)} disabled={!ready.length} />
          <PillButton title="Send" icon="share" flex onPress={send} disabled={!ready.length} />
        </View>
      </ActionBar>

      <SaveKitSheet visible={savingKit} onClose={() => setSavingKit(false)} kit={kit} lines={lines} sqft={sqft}
        onSaved={(k) => { setKitId(k.id); setSavingKit(false); toast.ok(`Kit “${k.name}” saved`); }}
        onDeleted={() => { setSavingKit(false); setKitId(BLANK); toast.ok('Kit deleted'); }} />
      {arriving ? <ArrivedSheet list={arriving} site={site} onClose={() => setArriving(null)} /> : null}
    </View>
  );
}

function SaveKitSheet({ visible, onClose, kit, lines, sqft, onSaved, onDeleted }: {
  visible: boolean; onClose: () => void; kit: Kit | null; lines: ListLine[]; sqft: number | null; onSaved: (k: Kit) => void; onDeleted: () => void;
}) {
  const store = useKits();
  const [mode, setMode] = useState<'Update this kit' | 'New kit'>(kit ? 'Update this kit' : 'New kit');
  const [name, setName] = useState(kit?.name ?? '');
  const updating = !!kit && mode === 'Update this kit';
  const save = () => {
    const n = (updating ? name || kit!.name : name).trim();
    if (!n) return;
    const k = linesToKit(lines, n, sqft, updating ? kit!.id : newId('kit'), new Date().toISOString());
    store.saveKit(k);
    onSaved(k);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Save as kit" scroll>
      {kit ? <OptionRow label="Save" options={['Update this kit', 'New kit'] as const} value={mode} onChange={(m) => { setMode(m); setName(m === 'New kit' ? '' : kit.name); }} /> : null}
      <Field label="Kit name" value={name} onChangeText={setName} placeholder="e.g. Interior repaint" />
      <AppText variant="caption">
        {sqft ? `Saved for a job of ${sqft.toLocaleString('en-IN')} sq ft. Next time, paint, putty and primer are worked out from the job’s size; brushes, rollers and paper stay as they are.`
          : 'No job size entered, so the kit keeps these quantities as they are. Enter the area first to have them worked out next time.'}
      </AppText>
      <Button title={updating ? 'Update kit' : 'Save kit'} onPress={save} disabled={!(updating ? name || kit!.name : name).trim()} full />
      {updating ? <Button title="Delete this kit" variant="destructive" onPress={() => { store.deleteKit(kit!.id); onDeleted(); }} full /> : null}
    </Sheet>
  );
}

/** Tick what reached the site; each ticked line is added to the project's Materials. */
function ArrivedSheet({ list, site, onClose }: { list: SentList; site: SiteRow; onClose: () => void }) {
  const { colors } = useTheme();
  const toast = useToast();
  const store = useKits();
  const add = useAddMaterial();
  const waiting = list.lines.filter((l) => !l.arrived);
  const [picked, setPicked] = useState<string[]>(waiting.map((l) => l.key));
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [shop, setShop] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!picked.length || busy) return;
    setBusy(true);
    let offline = false;
    try {
      for (const l of waiting.filter((x) => picked.includes(x.key))) {
        const price = num(prices[l.key] ?? '');
        const r = await add.mutateAsync({
          site_id: site.id, item_name: l.name, category: l.category, brand: 'Other', quantity: l.qty, unit: materialUnit(l.unit),
          color_type: 'White/Base', shade_name: null, color_code: null, formula_base: null,
          unit_price: price, total_cost: Math.round(price * l.qty * 100) / 100, billing_status: 'Contractor Expense',
          dispatch_date: format(new Date(), 'yyyy-MM-dd'), vendor_store_name: shop.trim() || null, invoice_bill_number: null,
          application_area: null, notes: `From material list (${list.kitName})`,
        } as Parameters<typeof add.mutateAsync>[0]);
        offline = offline || r.offline;
      }
      store.markArrived(list.id, picked);
      toast.ok(`${picked.length} ${picked.length === 1 ? 'item' : 'items'} added to Materials`, { body: offline ? 'Saved on this phone; it uploads when you’re back online.' : undefined });
      onClose();
    } catch (e) {
      toast.error('Couldn’t add the materials', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} title="What arrived?" scroll>
      <AppText variant="caption">Ticked items go into {site.site_name}’s Materials. Add the price for one unit if you have the bill; you can leave it blank.</AppText>
      {waiting.map((l) => {
        const on = picked.includes(l.key);
        return (
          <View key={l.key} style={styles.row}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${l.name}, ${qtyText(l.qty)} ${l.unit}`}
              onPress={() => setPicked((p) => (on ? p.filter((k) => k !== l.key) : [...p, l.key]))} style={[styles.row, { flex: 1 }]}>
              <View style={[styles.box, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.acc : 'transparent' }]}>
                {on ? <Icon name="check" size={14} color={colors.onAcc} strokeWidth={3} /> : null}
              </View>
              <AppText style={{ flex: 1 }}>{l.name} · {qtyText(l.qty)} {l.unit}</AppText>
            </Pressable>
            <TextInput value={prices[l.key] ?? ''} onChangeText={(t) => setPrices((p) => ({ ...p, [l.key]: t.replace(/[^0-9.]/g, '') }))}
              keyboardType="decimal-pad" placeholder="₹/unit" placeholderTextColor={colors.ink3} accessibilityLabel={`Price for one ${l.unit} of ${l.name}`}
              maxFontSizeMultiplier={1.3} style={[styles.qty, { width: 76, borderColor: colors.line, color: colors.ink }]} />
          </View>
        );
      })}
      <Field label="Shop" value={shop} onChangeText={setShop} placeholder="Where it was bought (optional)" />
      <Button title={busy ? 'Adding…' : `Add ${picked.length} to Materials`} onPress={save} disabled={!picked.length || busy} full />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sqft: { width: 100, height: 42, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontFamily: font.bold, fontSize: 16, textAlign: 'right' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 12, paddingVertical: 6, borderRadius: 14 },
  name: { flex: 1, minHeight: 40, fontFamily: font.regular, fontSize: 15 },
  qty: { width: 58, height: 38, borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, fontFamily: font.bold, fontSize: 15, textAlign: 'right' },
  unit: { minWidth: 44, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed' },
  sent: { marginHorizontal: 16, padding: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
