import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addDays, format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useBusiness } from '@/features/business/useBusiness';
import { useBankDetails } from '@/data/repositories/peopleRepos';
import { newPaymentId, shareHtmlAsPdf, useDisburse } from '@/data/repositories/payRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { formatWeekLabel } from '@shared/utils/dateUtils';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { OptionRow } from '@/components/Controls';
import { Banner, NavBar, Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState, ListGroup, SectionTitle } from '@/components/Surfaces';
import { payStatus } from '@/features/pay/logic';
import { salarySlipHtml } from '@/features/pay/slip';
import { usePayWeek } from '@/features/pay/usePayWeek';
import { ScreenSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { DAY_LABEL, leaveDays, weekDays } from '@/features/pay/weekDays';

const MODES = ['Cash', 'GPay', 'PhonePe'] as const;
const shiftLabel = (n: number) => (n === 0.5 ? '½' : n === 1.5 ? '1½' : String(n));

/** Worker statement — the "Worker statement" artboard, with the "Pay a painter" sheet. */
export default function WorkerStatementScreen() {
  const toast = useToast();
  const { labourId, week } = useLocalSearchParams<{ labourId: string; week: string }>();
  const biz = useBusiness();
  const { can } = useRole();
  const { colors } = useTheme();
  const { online } = useSync();
  const end = format(addDays(parseISO(week), 6), 'yyyy-MM-dd');
  const pw = usePayWeek(week, end);
  const sites = useSites();
  const bank = useBankDetails(labourId, can('bank.view'));
  const disburse = useDisburse();
  const [paying, setPaying] = useState<{ id: string } | null>(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]>('Cash');
  const [notes, setNotes] = useState('');

  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const s = pw.overview?.statements.find((x) => x.labour.id === labourId);

  if (!can('payroll.view')) return <Redirect href="/today" />;
  if (!s) return <Screen><NavBar transparent />{pw.query.isPending ? <ScreenSkeleton /> : <EmptyState title="Not found" />}</Screen>;

  const status = payStatus(s);
  const due = Math.max(0, s.totalPayableAmount - s.amountPaid);
  const days = weekDays(week, s.weekAttendance, format(new Date(), 'yyyy-MM-dd'), s.labour.joined_date);
  const leaves = leaveDays(days);
  const weekAdv = s.unsettledAdvances.filter((a) => a.date >= week);
  const olderAdv = s.unsettledAdvances.filter((a) => a.date < week);
  const payNow = Number(amount.replace(/[,₹\s]/g, ''));
  const leftAfter = Math.max(0, due - (Number.isFinite(payNow) ? payNow : 0));

  const openPay = () => {
    setAmount(String(due));
    setMode('Cash');
    setNotes('');
    setPaying({ id: newPaymentId() }); // one id per sheet: a repeated tap is the same payment
  };

  const confirm = () => {
    if (!paying || disburse.isPending) return;
    disburse.mutate({ statement: s, payNow, mode, paymentId: paying.id, notes, payments: pw.data?.payments ?? [] }, {
      onSuccess: (r) => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setPaying(null);
        const rest = r?.remaining_pending_balance ?? leftAfter;
        toast.ok(`Paid ${formatINR(payNow)} to ${s.labour.name}`, { body: `By ${mode}.${rest > 0 ? ` ${formatINR(rest)} moves to next week.` : ''}` });
      },
      onError: (e) => toast.error("Couldn't record the payment", `${(e as Error).message}\n\nNothing was saved twice. Check your connection and try again.`),
    });
  };

  const slip = () => shareHtmlAsPdf(salarySlipHtml(s, {
    business: biz,
    siteName: (id) => (id ? siteName.get(id) ?? 'Site' : 'Casual work'), weekLabel: formatWeekLabel(week, end),
  }), `Salary slip · ${s.labour.name}`).catch((e) => toast.error("Couldn't make the slip", (e as Error).message));

  const kv = (k: string, v: string, tone?: 'ok') => (
    <View style={[styles.kv, { borderBottomColor: colors.rowLine }]}>
      <AppText tone="ink2" style={{ fontSize: 14 }}>{k}</AppText>
      <AppText numeric tone={tone} style={{ fontSize: 14, fontFamily: font.semibold }}>{v}</AppText>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar title={s.labour.name} right={
        <Pressable accessibilityRole="button" accessibilityLabel="Painter profile" style={styles.ib}
          onPress={() => router.push({ pathname: '/more/painters/[id]', params: { id: s.labour.id } })}>
          <Icon name="painters" size={20} color={colors.ink} />
        </Pressable>} />
      <ScrollView contentContainerStyle={{ gap: 16, paddingVertical: 12 }}>
        <View style={{ paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="caption">{s.labour.role} · {formatINR(s.labour.daily_wage)} a shift · {formatWeekLabel(week, end)}</AppText>
          <Chip label={status.label} tone={status.tone} />
        </View>

        <View style={{ gap: 8 }}>
          <SectionTitle title={`Days worked · ${s.totalShiftsWorked} shifts${leaves ? ` · ${leaves} leave` : ''}`} />
          {days.length === 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>This week hasn’t started yet.</AppText> : (
            <ListGroup>
              {days.flatMap((d) => d.status === 'worked' ? d.rows.map((a, i) => (
                <View key={a.id} style={styles.dayRow}>
                  <AppText variant="caption" style={{ width: 64 }}>{i === 0 ? format(parseISO(d.date), 'EEE d') : ''}</AppText>
                  <AppText variant="bodyMedium" numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{a.is_casual_work ? 'Casual work' : siteName.get(a.site_id ?? '') ?? 'Site'}</AppText>
                  <AppText numeric tone="ink2" style={{ width: 30, fontFamily: font.semibold }}>{shiftLabel(Number(a.shift_count))}</AppText>
                  <AppText numeric style={{ width: 72, textAlign: 'right', fontFamily: font.semibold }}>{formatINR(Number(a.wage_for_day))}</AppText>
                </View>
              )) : [(
                <View key={d.date} style={styles.dayRow} accessibilityLabel={`${format(parseISO(d.date), 'EEEE d')}: ${DAY_LABEL[d.status]}`}>
                  <AppText variant="caption" style={{ width: 64 }}>{format(parseISO(d.date), 'EEE d')}</AppText>
                  <AppText variant="bodyMedium" tone={d.status === 'leave' ? 'warn' : 'ink3'} style={{ flex: 1, fontSize: 14 }}>{DAY_LABEL[d.status]}</AppText>
                  <AppText numeric tone="ink3" style={{ width: 72, textAlign: 'right' }}>—</AppText>
                </View>
              )])}
            </ListGroup>
          )}
        </View>

        {s.unsettledAdvances.length ? (
          <View style={{ gap: 8 }}>
            <SectionTitle title="Advances" />
            <ListGroup>
              {[...weekAdv.map((a) => ({ a, note: 'Taken back this week' })), ...olderAdv.map((a) => ({ a, note: 'Already counted in earlier weeks' }))].map(({ a, note }) => (
                <View key={a.id} style={styles.dayRow}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyMedium" style={{ fontSize: 14 }}>{format(parseISO(a.date), 'd MMM')} · {a.payment_mode}{a.reason ? ` · ${a.reason}` : ''}</AppText>
                    <AppText variant="caption">{note}</AppText>
                  </View>
                  <AppText numeric style={{ fontFamily: font.semibold }}>{formatINR(Number(a.amount))}</AppText>
                </View>
              ))}
            </ListGroup>
            <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Each advance comes off the week it was given, same as the web. Paying marks them settled.</AppText>
          </View>
        ) : null}

        <Card>
          <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}>
            {kv('Wages', formatINR(s.grossSalary))}
            {s.totalAdvancesToDeduct ? kv('Advance taken back', `− ${formatINR(s.totalAdvancesToDeduct)}`) : null}
            {kv('Left over from last week', formatINR(s.previousPendingBalance))}
            {s.advanceCarriedIn ? kv('Advance carried in', `− ${formatINR(s.advanceCarriedIn)}`) : null}
            <View style={styles.tot}><AppText variant="title3">To pay</AppText><AppText variant="figure" numeric>{formatINR(s.totalPayableAmount)}</AppText></View>
            {s.amountPaid > 0 ? kv(`Paid${s.paidDate ? ` · ${format(parseISO(s.paidDate), 'd MMM')}` : ''}${s.paymentMode ? ` · ${s.paymentMode}` : ''}`, formatINR(s.amountPaid), 'ok') : null}
            {s.amountPaid > 0 && due > 0 ? kv('Still to pay', formatINR(due)) : null}
            {s.advanceCarriedForward ? kv('Advance still to recover', formatINR(s.advanceCarriedForward)) : null}
          </View>
        </Card>
      </ScrollView>

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <Button title="Salary slip" variant="secondary" style={{ flex: 1 }} onPress={slip} />
        <Button title={due > 0 ? `Pay ${formatINR(due)}` : 'Fully paid'} style={{ flex: 1.4 }} disabled={due <= 0 || !can('payroll.disburse')} onPress={openPay} />
      </View>

      <Sheet visible={!!paying} onClose={() => !disburse.isPending && setPaying(null)}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
          <View>
            <AppText variant="title2" accessibilityRole="header">Pay {s.labour.name}</AppText>
            <AppText variant="caption">Week {formatWeekLabel(week, end)} · to pay {formatINR(due)}</AppText>
          </View>
          <View style={{ gap: 6 }}>
            <AppText variant="label">Paying now</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', height: 56, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.control, paddingHorizontal: 12 }}>
              <AppText style={{ fontSize: 28, color: colors.ink3, marginRight: 6 }}>₹</AppText>
              <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" accessibilityLabel="Amount paying now in rupees"
                style={{ flex: 1, fontSize: 28, fontFamily: font.semibold, color: colors.ink }} maxFontSizeMultiplier={1.2} />
            </View>
            <AppText variant="caption">Pay less and the rest moves to next week.</AppText>
          </View>
          <OptionRow label="How" options={MODES} value={mode} onChange={setMode} />
          <Card style={{ marginHorizontal: 0, backgroundColor: colors.wash }}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
              {weekAdv.length ? kv('Advance settled', weekAdv.map((a) => `${formatINR(Number(a.amount))} · ${format(parseISO(a.date), 'd MMM')}`).join(', ')) : null}
              {bank.data?.upi_id ? kv('UPI', bank.data.upi_id) : null}
              {kv('Left for next week', formatINR(leftAfter))}
            </View>
          </Card>
          <Field label="Note" value={notes} onChangeText={setNotes} placeholder="Optional" />
          {!online ? <Banner>Needs internet. Money is never queued offline.</Banner> : (
            <AppText variant="caption">Needs internet. Recorded once, even if you tap twice.</AppText>
          )}
          <Button title={payNow > 0 ? `Confirm ${formatINR(payNow)} paid` : 'Enter an amount'} onPress={confirm} loading={disburse.isPending}
            disabled={!online || !(payNow > 0) || payNow > due} full />
          {payNow > due ? <AppText variant="caption" tone="bad">That's more than the {formatINR(due)} left this week.</AppText> : null}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  ib: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 46, paddingVertical: 6 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1 },
  tot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 10 },
  foot: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, borderTopWidth: 1 },
});
