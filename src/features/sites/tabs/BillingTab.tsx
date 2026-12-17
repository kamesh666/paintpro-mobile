import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import { useBusiness } from '@/features/business/useBusiness';
import { useAddClientPayment, useSiteLedger } from '@/data/repositories/siteRepos';
import { shareHtmlAsPdf } from '@/data/repositories/payRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { OptionRow } from '@/components/Controls';
import { Banner, Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { billingTotals, billingWeeks, invoiceHtml, isAdvance, noteText, paymentNote, receiptHtml } from '../billing';
import type { ClientPaymentRow, SiteRow } from '../logic';
import { useSitesWithMoney } from '../useSiteData';
import { ListSkeleton } from '@/components/Skeleton';

const MODES = ['Cash', 'GPay', 'PhonePe'] as const;

/** Billing + client payments — the "Site billing" artboard (contractor only). */
export function BillingTab({ site }: { site: SiteRow }) {
  const biz = useBusiness();
  const { colors } = useTheme();
  const { online } = useSync();
  const ledger = useSiteLedger();
  const data = useSitesWithMoney();
  const add = useAddClientPayment();
  const [recording, setRecording] = useState(false);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]>('Cash');
  const [ref, setRef] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [advance, setAdvance] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<ClientPaymentRow | null>(null);

  const payments = useMemo(() => (ledger.data?.payments ?? []).filter((p) => p.site_id === site.id)
    .sort((a, b) => b.payment_date.localeCompare(a.payment_date)), [ledger.data, site.id]);
  const weeks = useMemo(() => billingWeeks(site, data.attendance, payments, format(new Date(), 'yyyy-MM-dd')), [site, data.attendance, payments]);
  const t = billingTotals(site, weeks, payments);
  const labour = site.site_type === 'Labour-Based';

  const save = () => {
    const n = Number(amount.replace(/[,₹\s]/g, ''));
    if (!(n > 0)) return setError('Enter the amount received.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Date must be YYYY-MM-DD.');
    add.mutate({ site_id: site.id, amount: n, payment_date: date, payment_mode: mode, transaction_ref: ref, notes: paymentNote(advance, note) }, {
      onSuccess: () => { setRecording(false); setAmount(''); setRef(''); setNote(''); setError(null); },
      onError: (e) => setError((e as Error).message),
    });
  };

  const startRecording = () => {
    // Nothing due yet (work not started, or already paid ahead): most likely an advance.
    setAdvance(t.due <= 0);
    setRecording(true);
  };

  const receipt = (p: ClientPaymentRow) => shareHtmlAsPdf(
    receiptHtml(site, p, t, biz, `RCPT-${p.payment_date.slice(2).replace(/-/g, '')}-${p.id.replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase()}`),
    `${isAdvance(p) ? 'Advance receipt' : 'Receipt'} · ${site.site_name}`).catch((e) => Alert.alert("Couldn't make the receipt", (e as Error).message));

  const invoice = () => shareHtmlAsPdf(
    invoiceHtml(site, weeks, payments, biz,
      `INV-${site.site_name.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}-${format(new Date(), 'yyMMdd')}`),
    `Invoice · ${site.site_name}`).catch((e) => Alert.alert("Couldn't make the invoice", (e as Error).message));

  if (ledger.isPending) return <View style={{ paddingTop: 12 }}><ListSkeleton figures={2} /></View>;

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 24 }}>
        <AppText variant="caption" style={{ paddingHorizontal: 16 }}>
          {labour ? `Labour-based · ${formatINR(Number(site.client_rate_per_shift || 0))} per shift` : `Contract · ${formatINR(Number(site.total_budget || 0))}`}
        </AppText>
        <Card>
          <View style={{ flexDirection: 'row' }}>
            {([['Billed', t.billed, 'ink'], ['Received', t.received, 'ok'],
              t.inHand > 0 ? ['Advance in hand', t.inHand, 'acc'] : ['Due', t.due, t.due > 0 ? 'warn' : 'ink']] as [string, number, 'ink' | 'ok' | 'acc' | 'warn'][]).map(([l, v, tone], i) => (
              <View key={l} style={[styles.fig, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.rowLine }]}>
                <AppText variant="caption">{l}</AppText>
                <AppText numeric tone={tone} style={{ fontSize: 18, lineHeight: 24, fontFamily: font.semibold }}>{formatINR(v)}</AppText>
              </View>
            ))}
          </View>
        </Card>
        {t.inHand > 0 || t.advances > 0 ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16, marginTop: -6 }}>
            {t.advances > 0 ? `Advance received ${formatINR(t.advances)}. ` : ''}
            {t.inHand > 0
              ? labour && t.shiftsCovered !== null
                ? `${formatINR(t.inHand)} not yet used: covers about ${t.shiftsCovered} more ${t.shiftsCovered === 1 ? 'shift' : 'shifts'} at ${formatINR(Number(site.client_rate_per_shift || 0))}. New weeks are marked paid from it as shifts are added.`
                : `${formatINR(t.inHand)} paid above the contract value.`
              : 'All of it is used against work billed.'}
          </AppText>
        ) : null}

        {labour ? (
          <View style={{ gap: 8 }}>
            <SectionTitle title="By week" />
            {weeks.length === 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>No shifts yet.</AppText> : (
              <ListGroup>
                {[...weeks].reverse().map((w) => (
                  <ListRow key={w.start} title={w.label}
                    subtitle={`${w.shifts} shifts${w.status === 'Part paid' ? ` · ${formatINR(w.received)} received` : w.status === 'This week' ? ' so far' : ''}`}
                    right={<View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <AppText variant="title3" numeric>{formatINR(w.amount)}</AppText>
                      <Chip label={w.status} tone={w.tone} />
                    </View>} />
                ))}
              </ListGroup>
            )}
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <SectionTitle title="Payments from client" />
          {payments.length === 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Nothing received yet.</AppText> : (
            <ListGroup>
              {payments.map((p) => (
                <ListRow key={p.id} title={`${format(parseISO(p.payment_date), 'd MMM')} · ${p.payment_mode}`} chevron onPress={() => setOpen(p)}
                  subtitle={[p.transaction_ref ? `Ref ${p.transaction_ref}` : null, noteText(p)].filter(Boolean).join(' · ') || undefined}
                  right={<View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <AppText variant="title3" numeric tone="ok">{formatINR(Number(p.amount))}</AppText>
                    {isAdvance(p) ? <Chip label="Advance" tone="acc" /> : null}
                  </View>} />
              ))}
            </ListGroup>
          )}
        </View>
      </Screen>

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <Button title="Invoice PDF" variant="secondary" style={{ flex: 1 }} onPress={invoice} />
        <Button title="Record payment" style={{ flex: 1.3 }} onPress={startRecording} />
      </View>

      <Sheet visible={recording} onClose={() => setRecording(false)} title="Payment from client">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
          {!online ? <Banner>Needs internet. Client payments save straight to the server.</Banner> : null}
          <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <OptionRow label="How" options={MODES} value={mode} onChange={setMode} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyMedium">Advance</AppText>
              <AppText variant="caption">Paid before the work it is for. Shows as Advance on the invoice and receipt.</AppText>
            </View>
            <Switch value={advance} onValueChange={setAdvance} accessibilityLabel="This payment is an advance"
              trackColor={{ true: colors.acc, false: colors.line2 }} />
          </View>
          <Field label="Reference" value={ref} onChangeText={setRef} placeholder="UPI ref (optional)" />
          <Field label="Note" value={note} onChangeText={setNote} placeholder={advance ? 'e.g. Advance before starting' : 'Optional'} />
          <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} error={error} />
          <Button title="Save payment" onPress={save} loading={add.isPending} disabled={!online} full />
        </ScrollView>
      </Sheet>

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open ? `${formatINR(Number(open.amount))} from ${site.client_name}` : undefined}>
        {open ? (
          <View style={{ gap: 12 }}>
            <AppText variant="caption" style={{ fontSize: 14 }}>
              {isAdvance(open) ? 'Advance · ' : ''}{format(parseISO(open.payment_date), 'd MMM yyyy')} · {open.payment_mode}
              {open.transaction_ref ? ` · Ref ${open.transaction_ref}` : ''}{noteText(open) ? ` · ${noteText(open)}` : ''}
            </AppText>
            <Button title="Share receipt PDF" icon="share" onPress={() => { const p = open; setOpen(null); receipt(p); }} full />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fig: { flex: 1, paddingHorizontal: 12, paddingVertical: 12 },
  foot: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, borderTopWidth: 1 },
});
