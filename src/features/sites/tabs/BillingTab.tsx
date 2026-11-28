import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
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
import { billingTotals, billingWeeks, invoiceHtml } from '../billing';
import type { SiteRow } from '../logic';
import { useSitesWithMoney } from '../useSiteData';

const MODES = ['Cash', 'GPay', 'PhonePe'] as const;

/** Billing + client payments — the "Site billing" artboard (contractor only). */
export function BillingTab({ site }: { site: SiteRow }) {
  const ws = useWorkspace();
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
  const [error, setError] = useState<string | null>(null);

  const payments = useMemo(() => (ledger.data?.payments ?? []).filter((p) => p.site_id === site.id)
    .sort((a, b) => b.payment_date.localeCompare(a.payment_date)), [ledger.data, site.id]);
  const weeks = useMemo(() => billingWeeks(site, data.attendance, payments, format(new Date(), 'yyyy-MM-dd')), [site, data.attendance, payments]);
  const t = billingTotals(site, weeks, payments);
  const labour = site.site_type === 'Labour-Based';

  const save = () => {
    const n = Number(amount.replace(/[,₹\s]/g, ''));
    if (!(n > 0)) return setError('Enter the amount received.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Date must be YYYY-MM-DD.');
    add.mutate({ site_id: site.id, amount: n, payment_date: date, payment_mode: mode, transaction_ref: ref }, {
      onSuccess: () => { setRecording(false); setAmount(''); setRef(''); setError(null); },
      onError: (e) => setError((e as Error).message),
    });
  };

  const invoice = () => shareHtmlAsPdf(
    invoiceHtml(site, weeks, payments, { name: ws.org?.name ?? ws.displayName, gstin: ws.profile?.gstin ?? ws.profile?.gst_number, phone: ws.org?.phone_number, address: ws.org?.address },
      `INV-${site.site_name.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}-${format(new Date(), 'yyMMdd')}`),
    `Invoice · ${site.site_name}`).catch((e) => Alert.alert("Couldn't make the invoice", (e as Error).message));

  if (ledger.isPending) return <EmptyState title="Loading…" />;

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 24 }}>
        <AppText variant="caption" style={{ paddingHorizontal: 16 }}>
          {labour ? `Labour-based · ${formatINR(Number(site.client_rate_per_shift || 0))} per shift` : `Contract · ${formatINR(Number(site.total_budget || 0))}`}
        </AppText>
        <Card>
          <View style={{ flexDirection: 'row' }}>
            {([['Billed', t.billed, 'ink'], ['Received', t.received, 'ok'], ['Due', t.due, t.due > 0 ? 'warn' : 'ink']] as const).map(([l, v, tone], i) => (
              <View key={l} style={[styles.fig, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.rowLine }]}>
                <AppText variant="caption">{l}</AppText>
                <AppText numeric tone={tone} style={{ fontSize: 18, lineHeight: 24, fontFamily: font.semibold }}>{formatINR(v)}</AppText>
              </View>
            ))}
          </View>
        </Card>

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
                <ListRow key={p.id} title={`${format(parseISO(p.payment_date), 'd MMM')} · ${p.payment_mode}`}
                  subtitle={[p.transaction_ref ? `Ref ${p.transaction_ref}` : null, p.notes].filter(Boolean).join(' · ') || undefined}
                  right={<AppText variant="title3" numeric tone="ok">{formatINR(Number(p.amount))}</AppText>} />
              ))}
            </ListGroup>
          )}
        </View>
      </Screen>

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <Button title="Invoice PDF" variant="secondary" style={{ flex: 1 }} onPress={invoice} />
        <Button title="Record payment" style={{ flex: 1.3 }} onPress={() => setRecording(true)} />
      </View>

      <Sheet visible={recording} onClose={() => setRecording(false)} title="Payment from client">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
          {!online ? <Banner>Needs internet. Client payments save straight to the server.</Banner> : null}
          <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <OptionRow label="How" options={MODES} value={mode} onChange={setMode} />
          <Field label="Reference" value={ref} onChangeText={setRef} placeholder="UPI ref or note (optional)" />
          <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} error={error} />
          <Button title="Save payment" onPress={save} loading={add.isPending} disabled={!online} full />
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fig: { flex: 1, paddingHorizontal: 12, paddingVertical: 12 },
  foot: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, borderTopWidth: 1 },
});
