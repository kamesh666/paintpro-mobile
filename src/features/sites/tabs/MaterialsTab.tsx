import { useMemo, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { router } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useAddMaterial, useMarkClaimed, useSiteLedger } from '@/data/repositories/siteRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { FilterChips, OptionRow } from '@/components/Controls';
import { ActionBar, Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState, ListGroup, ListRow } from '@/components/Surfaces';
import { BILLING, MATERIAL_CATEGORIES, MATERIAL_UNITS, materialStatus, materialSummary, type MaterialRow, type SiteRow } from '../logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { hasShade, shadeText } from '@/features/shades/materialShade';
import { ShadeSuggestions, ShadeTag } from '@/features/shades/ShadeTag';

/** `startAdding`: open the Add material sheet straight away (from the project action bar). */
export function MaterialsTab({ site, startAdding = false }: { site: SiteRow; startAdding?: boolean }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { can } = useRole();
  const ledger = useSiteLedger();
  const claim = useMarkClaimed();
  const { online } = useSync();
  const [filter, setFilter] = useState('all');
  const [adding, setAdding] = useState(startAdding);
  const [open, setOpen] = useState<MaterialRow | null>(null);

  const all = useMemo(() => (ledger.data?.materials ?? []).filter((m) => m.site_id === site.id)
    .sort((a, b) => b.dispatch_date.localeCompare(a.dispatch_date) || b.created_at.localeCompare(a.created_at)), [ledger.data, site.id]);
  const sum = materialSummary(all);
  const cats = [...new Set(all.map((m) => m.category))].slice(0, 4);
  const rows = all.filter((m) => filter === 'all' ? true : filter === 'claim' ? materialStatus(m).label === 'To claim' : m.category === filter);

  const share = () => {
    const lines = all.map((m) => `• ${m.item_name} — ${m.quantity} ${m.unit}${hasShade(m) ? ` (${shadeText(m)})` : ''} — ${formatINR(Number(m.total_cost))}`);
    Share.share({ message: `*${site.site_name}* materials\n${lines.join('\n')}\n\nTotal ${formatINR(sum.total)}` }).catch(() => {});
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 24 }}>
        <Card padded>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <AppText variant="caption">Material on this site</AppText>
              <AppText variant="title3" numeric>{formatINR(sum.total)}</AppText>
            </View>
            {sum.total > 0 ? <Bar segments={[{ pct: (sum.contractor / sum.total) * 100, tone: 'ok' }, { pct: ((sum.toClaim + sum.claimed) / sum.total) * 100, tone: 'warn' }]}
              label={`Your cost ${formatINR(sum.contractor)}, client-reimbursed ${formatINR(sum.toClaim + sum.claimed)}`} /> : null}
            <AppText variant="caption">
              {sum.toClaimCount > 0 ? <AppText variant="caption" tone="warn" style={{ fontWeight: '600' }}>{formatINR(sum.toClaim)} to claim</AppText> : 'Nothing to claim'}
              {sum.toClaimCount > 0 ? ` from client · ${sum.toClaimCount} ${sum.toClaimCount === 1 ? 'bill' : 'bills'}` : ''} · your cost {formatINR(sum.contractor)}
            </AppText>
          </View>
        </Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <FilterChips label="Filter materials" value={filter} onChange={setFilter} options={[
              { value: 'all', label: `All ${all.length}` },
              ...(sum.toClaimCount ? [{ value: 'claim', label: `To claim ${sum.toClaimCount}` }] : []),
              ...cats.map((c) => ({ value: c, label: c })),
            ]} />
          </View>
          {all.length ? <Button title="Share" variant="ghost" compact onPress={share} accessibilityHint="Share the list, e.g. on WhatsApp" /> : null}
        </View>
        {ledger.isPending ? <ListSkeleton /> : rows.length === 0 ? <EmptyState title="No materials yet" body="Tap + to add what was sent to site." /> : (
          <ListGroup>
            {rows.map((m) => {
              const st = materialStatus(m);
              return (
                <ListRow key={m.id} title={m.item_name}
                  subtitle={`${m.quantity} ${m.unit} · ${m.vendor_store_name ? `${m.vendor_store_name} · ` : ''}${format(parseISO(m.dispatch_date), 'd MMM')}`}
                  below={<ShadeTag shade={m} />}
                  accessibilityLabel={`${m.item_name}${hasShade(m) ? `, shade ${shadeText(m)}` : ''}`}
                  onPress={() => setOpen(m)}
                  right={<View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <AppText variant="title3" numeric>{formatINR(Number(m.total_cost))}</AppText>
                    <Chip label={st.label} tone={st.tone} />
                  </View>} />
              );
            })}
          </ListGroup>
        )}
      </Screen>
      {can('field.add') ? (
        <ActionBar>
          <Button title="Material list" icon="doc" variant="secondary" style={{ flex: 1 }}
            onPress={() => router.push({ pathname: '/sites/material-list', params: { site: site.id } })} />
          <Button title="Add material" icon="plus" style={{ flex: 1 }} onPress={() => setAdding(true)} />
        </ActionBar>
      ) : null}
      <AddMaterialSheet site={site} visible={adding} onClose={() => setAdding(false)} />
      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.item_name}>
        {open ? (
          <View style={{ gap: 12 }}>
            <ShadeTag shade={open} large />
            <AppText variant="caption" style={{ fontSize: 14 }}>
              {open.brand} · {open.category} · {open.quantity} {open.unit} × {formatINR(Number(open.unit_price))} = {formatINR(Number(open.total_cost))}
            </AppText>
            <AppText variant="caption">{open.billing_status}{open.is_reimbursed && open.reimbursement_date ? ` · claimed ${format(parseISO(open.reimbursement_date), 'd MMM')}` : ''}</AppText>
            {open.billing_status === BILLING.reimbursed && !open.is_reimbursed && can('clientPayments.manage') ? (
              <Button title={online ? 'Mark as claimed from client' : 'Needs internet'} disabled={!online} loading={claim.isPending}
                onPress={() => claim.mutate({ ids: [open.id] }, {
                  onSuccess: () => setOpen(null), onError: (e) => toast.error("Couldn't update", (e as Error).message) })} />
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const BILLING_OPTIONS = ['My cost', 'Client pays back', 'Client gave'] as const;
const billingValue = { 'My cost': BILLING.contractor, 'Client pays back': BILLING.reimbursed, 'Client gave': BILLING.supplied } as const;

function AddMaterialSheet({ site, visible, onClose }: { site: SiteRow; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const add = useAddMaterial();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<(typeof MATERIAL_CATEGORIES)[number]>('Putty');
  const [brand, setBrand] = useState('Asian Paints');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<(typeof MATERIAL_UNITS)[number]>('Bag');
  const [price, setPrice] = useState('');
  const [shade, setShade] = useState('');
  const [code, setCode] = useState('');
  const [vendor, setVendor] = useState('');
  const [billing, setBilling] = useState<(typeof BILLING_OPTIONS)[number]>('My cost');
  const [error, setError] = useState<string | null>(null);
  const total = Math.round((Number(qty) || 0) * (Number(price) || 0) * 100) / 100;

  const reset = () => { setName(''); setQty(''); setPrice(''); setShade(''); setCode(''); setVendor(''); setError(null); };

  const submit = () => {
    if (name.trim().length < 2) return setError('Enter the item name.');
    if (!(Number(qty) > 0)) return setError('Enter the quantity.');
    if (!(Number(price) >= 0) || price === '') return setError('Enter the price for one unit (0 if the client gave it).');
    add.mutate({
      site_id: site.id, item_name: name.trim(), category, brand: brand.trim() || 'Other', quantity: Number(qty), unit,
      color_type: shade.trim() || code.trim() ? 'Tinted/Color' : 'White/Base', shade_name: shade.trim() || null, color_code: code.trim() || null, formula_base: null,
      unit_price: Number(price), total_cost: total, billing_status: billingValue[billing], dispatch_date: format(new Date(), 'yyyy-MM-dd'),
      vendor_store_name: vendor.trim() || null, invoice_bill_number: null, application_area: null, notes: null,
    }, {
      onSuccess: (r) => { reset(); onClose(); toast.ok(`${name.trim()} added`, { body: r.offline ? 'Saved on this phone; it uploads when you’re back online.' : undefined, undo: r.undo }); },
      onError: (e) => setError((e as Error).message),
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Add material">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <Field label="Item" value={name} onChangeText={setName} placeholder="e.g. Wall putty 40 kg" />
        <OptionRow label="Category" options={MATERIAL_CATEGORIES} value={category} onChange={setCategory} />
        <Field label="Brand" value={brand} onChangeText={setBrand} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Price per unit (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" /></View>
        </View>
        <OptionRow label="Unit" options={MATERIAL_UNITS} value={unit} onChange={setUnit} />
        <OptionRow label="Who pays" options={BILLING_OPTIONS} value={billing} onChange={setBilling} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Shade name" value={shade} onChangeText={setShade} autoCorrect={false} placeholder="If tinted" /></View>
          <View style={{ flex: 1 }}><Field label="Shade code" value={code} onChangeText={setCode} autoCorrect={false} autoCapitalize="characters" placeholder="e.g. GG 7113" /></View>
        </View>
        <ShadeSuggestions shade={{ brand, shade_name: shade, color_code: code }} onPick={(c) => { setShade(c.name); setCode(c.code); setBrand(c.brand); }} />
        <Field label="Shop" value={vendor} onChangeText={setVendor} placeholder="Optional" />
        {error ? <AppText variant="caption" tone="bad">{error}</AppText> : null}
        <Button title={`Save · ${formatINR(total)}`} onPress={submit} loading={add.isPending} full />
      </ScrollView>
    </Sheet>
  );
}

