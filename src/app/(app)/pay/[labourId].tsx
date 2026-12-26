import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addDays, format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useBusiness } from '@/features/business/useBusiness';
import { useBankDetails, useMoveAdvance, useSaveUpiId } from '@/data/repositories/peopleRepos';
import { newPaymentId, shareHtmlAsPdf, useDisburse } from '@/data/repositories/payRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { formatWeekLabel } from '@shared/utils/dateUtils';
import { advanceDay, advanceWeek, advanceWeekChoices, takeBackRange } from '@shared/lib/calculators/payroll-calculator';
import type { Attendance, SalaryAdvance, WeeklyPayment } from '@shared/types';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { OptionRow } from '@/components/Controls';
import { TakeBackSheet } from '@/components/TakeBackSheet';
import { WeekPicker } from '@/components/WeekPicker';
import { Banner, NavBar, Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState, ListGroup, SectionTitle } from '@/components/Surfaces';
import { payStatus } from '@/features/pay/logic';
import { weekName } from '@/features/pay/takeBack';
import { toWeb } from '@/features/today/summary';
import { isUpiId, mobileDigits, payNote, phoneUpiGuesses, upiPayUrl, type UpiApp } from '@/features/pay/upi';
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
  // GPay / PhonePe: auto opens the app with the amount filled in; manual only records it.
  const [how, setHow] = useState<'auto' | 'manual'>('auto');
  const [upi, setUpi] = useState('');
  const [upiRef, setUpiRef] = useState('');
  const [opened, setOpened] = useState(false);
  const saveUpi = useSaveUpiId(labourId);
  const move = useMoveAdvance();
  const [parting, setParting] = useState(false);
  const [moving, setMoving] = useState<{ advance: SalaryAdvance; weeks: string[]; to: string } | null>(null);

  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const s = pw.overview?.statements.find((x) => x.labour.id === labourId);

  if (!can('payroll.view')) return <Redirect href="/today" />;
  if (!s) return <Screen><NavBar transparent />{pw.query.isPending ? <ScreenSkeleton /> : <EmptyState title="Not found" />}</Screen>;

  const status = payStatus(s);
  const due = Math.max(0, s.totalPayableAmount - s.amountPaid);
  const days = weekDays(week, s.weekAttendance, format(new Date(), 'yyyy-MM-dd'), s.labour.joined_date);
  const leaves = leaveDays(days);
  const today = format(new Date(), 'yyyy-MM-dd');
  const weekAdv = s.unsettledAdvances.filter((a) => advanceDay(a) >= week);
  const olderAdv = s.unsettledAdvances.filter((a) => advanceDay(a) < week);
  const advRows = [
    ...weekAdv.map((a) => ({ a, note: a.date < week ? 'Moved here from an earlier week' : 'Taken back this week' })),
    ...s.laterAdvances.map((a) => ({ a, note: `Comes off later: ${weekName(advanceWeek(a), today)}` })),
    ...olderAdv.map((a) => ({ a, note: 'Already counted in earlier weeks' })),
  ];

  const range = takeBackRange(s, toWeb<WeeklyPayment>(pw.data?.payments ?? []));
  const canPart = can('payroll.disburse') && !range.locked && (weekAdv.length > 0 || s.laterAdvances.length > 0);

  const openMove = (a: SalaryAdvance) => {
    const d = pw.data;
    const weeks = d ? advanceWeekChoices(a, s.labour, toWeb<Attendance>(d.attendance), toWeb<SalaryAdvance>(d.advances), toWeb<WeeklyPayment>(d.payments ?? []), today) : [];
    if (weeks.length < 2) return toast.error('This advance can’t be moved', 'A later week is already paid, so its pay is final.');
    setMoving({ advance: a, weeks, to: advanceWeek(a) });
  };
  const saveMove = () => {
    if (!moving || move.isPending) return;
    const { advance, to } = moving;
    move.mutate({ id: advance.id, week: to }, {
      onSuccess: () => { setMoving(null); toast.ok(`${formatINR(Number(advance.amount))} comes off: ${weekName(to, today)}`); },
      onError: (e) => toast.error('Couldn’t move the advance', (e as Error).message),
    });
  };
  const payNow = Number(amount.replace(/[,₹\s]/g, ''));
  const leftAfter = Math.max(0, due - (Number.isFinite(payNow) ? payNow : 0));

  const openPay = () => {
    setAmount(String(due));
    setMode('Cash');
    setNotes('');
    setHow('auto');
    setUpi(bank.data?.upi_id ?? '');
    setUpiRef('');
    setOpened(false);
    setPaying({ id: newPaymentId() }); // one id per sheet: a repeated tap is the same payment
  };

  const upiMode = mode !== 'Cash';
  const auto = upiMode && how === 'auto';
  const phone = mobileDigits(s.labour.phone_number);
  const guesses = phoneUpiGuesses(s.labour.phone_number).filter((g) => g !== upi.trim());

  /** Opens GPay / PhonePe on its pay screen; the person checks the name there and enters their PIN. */
  const openUpi = async () => {
    const app = mode as UpiApp;
    const id = upi.trim();
    if (id !== (bank.data?.upi_id ?? '')) {
      try { await saveUpi.mutateAsync(id); } catch (e) { toast.error("Couldn't save the UPI ID", (e as Error).message); }
    }
    const url = upiPayUrl(app, { upiId: id, name: s.labour.name, amount: payNow, note: `${biz.name ? `${biz.name} ` : ''}wages ${formatWeekLabel(week, end)}` }, Platform.OS);
    try {
      await Linking.openURL(url);
      setOpened(true);
    } catch {
      toast.error(`Couldn't open ${app}`, `Check ${app} is installed on this phone, or pay in the app yourself and choose Manual.`);
    }
  };

  const confirm = () => {
    if (!paying || disburse.isPending) return;
    const saved = auto ? payNote(notes, { app: mode as UpiApp, upiId: upi, ref: upiRef }) : notes;
    disburse.mutate({ statement: s, payNow, mode, paymentId: paying.id, notes: saved, payments: pw.data?.payments ?? [] }, {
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

        {advRows.length ? (
          <View style={{ gap: 8 }}>
            <SectionTitle title="Advances" />
            <ListGroup>
              {advRows.map(({ a, note }) => (
                <Pressable key={a.id} style={styles.dayRow} disabled={!can('payroll.disburse')} onPress={() => openMove(a)}
                  accessibilityRole="button" accessibilityLabel={`${formatINR(Number(a.amount))} given ${format(parseISO(a.date), 'd MMM')}. ${note}`} accessibilityHint="Choose the week it is taken back">
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyMedium" style={{ fontSize: 14 }}>{format(parseISO(a.date), 'd MMM')} · {a.payment_mode}{a.reason ? ` · ${a.reason}` : ''}</AppText>
                    <AppText variant="caption">{note}</AppText>
                  </View>
                  <AppText numeric style={{ fontFamily: font.semibold }}>{formatINR(Number(a.amount))}</AppText>
                  {can('payroll.disburse') ? <Icon name="chevronRight" size={16} color={colors.ink3} /> : null}
                </Pressable>
              ))}
            </ListGroup>
            <AppText variant="caption" style={{ paddingHorizontal: 16 }}>An advance comes off the week it was given, unless you choose a later one.{can('payroll.disburse') ? ' Tap one to change its week.' : ''}</AppText>
            {canPart ? <Button title="Take back only part" variant="secondary" compact style={{ marginHorizontal: 16, minHeight: 44 }} onPress={() => setParting(true)} /> : null}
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
            {s.laterAdvances.length ? kv('Advance to take back later', formatINR(s.laterAdvances.reduce((t, a) => t + Number(a.amount), 0))) : null}
            {s.advanceCarriedForward ? kv('Advance still to recover', formatINR(s.advanceCarriedForward)) : null}
          </View>
        </Card>
      </ScrollView>

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <Button title="Salary slip" variant="secondary" style={{ flex: 1 }} onPress={slip} />
        <Button title={due > 0 ? `Pay ${formatINR(due)}` : 'Fully paid'} style={{ flex: 1.4 }} disabled={due <= 0 || !can('payroll.disburse')} onPress={openPay} />
      </View>

      <TakeBackSheet statement={s} max={range.max} today={today} visible={parting} onClose={() => setParting(false)} />

      <Sheet visible={!!moving} onClose={() => !move.isPending && setMoving(null)} title="Take back from which week?">
        {moving ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
            <AppText variant="caption">{formatINR(Number(moving.advance.amount))} given to {s.labour.name} on {format(parseISO(moving.advance.date), 'd MMM')}. That date doesn’t change.</AppText>
            <WeekPicker label="Week to take it back" weeks={moving.weeks} value={moving.to} today={today} onChange={(to) => setMoving({ ...moving, to })} />
            {!online ? <Banner>Needs internet.</Banner> : null}
            <Button title="Save" onPress={saveMove} loading={move.isPending} disabled={!online || moving.to === advanceWeek(moving.advance)} full />
          </ScrollView>
        ) : null}
      </Sheet>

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
          <OptionRow label="How" options={MODES} value={mode} onChange={(m) => { setMode(m); setOpened(false); }} />
          {upiMode ? (
            <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={`How to pay by ${mode}`}>
              {([['auto', `Auto: open ${mode} with ${formatINR(payNow > 0 ? payNow : due)} filled in`], ['manual', 'Manual: I’ve already paid, just record it']] as const).map(([k, label]) => {
                const on = how === k;
                return (
                  <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { setHow(k); setOpened(false); }}
                    style={[styles.check, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.accWash : colors.surface }]}>
                    <View style={[styles.box, { borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : 'transparent' }]}>
                      {on ? <Icon name="check" size={14} color={colors.onAcc} strokeWidth={3} /> : null}
                    </View>
                    <AppText style={{ flex: 1, fontSize: 15 }}>{label}</AppText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {auto && !opened ? (
            <View style={{ gap: 8 }}>
              <Field label={`${s.labour.name}’s UPI ID`} value={upi} onChangeText={setUpi} autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
                placeholder="e.g. ravi@okaxis" error={upi.trim() && !isUpiId(upi) ? 'A UPI ID looks like name@bank' : undefined}
                hint={bank.data?.upi_id && upi.trim() === bank.data.upi_id ? 'Saved for next time' : 'Saved for next time when you pay'} />
              {guesses.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <AppText variant="caption" style={{ width: '100%' }}>From their phone number (check the name {mode} shows):</AppText>
                  {guesses.map((g) => (
                    <Pressable key={g} accessibilityRole="button" accessibilityLabel={`Use ${g}`} onPress={() => setUpi(g)} style={[styles.guess, { backgroundColor: colors.tile }]}>
                      <AppText variant="label" tone="ink">{g}</AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {phone ? <AppText variant="caption">No UPI ID? Pay to {phone} inside {mode}, then choose Manual.</AppText> : null}
            </View>
          ) : null}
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
          {auto && opened ? (
            <Card style={{ marginHorizontal: 0, backgroundColor: colors.wash }}>
              <View style={{ padding: 16, gap: 10 }}>
                <AppText variant="bodyMedium">Did {formatINR(payNow)} reach {s.labour.name}?</AppText>
                <AppText variant="caption">Only say yes once {mode} shows the payment as successful. Nothing is recorded until you do.</AppText>
                <Field label="UPI reference" value={upiRef} onChangeText={setUpiRef} keyboardType="number-pad" placeholder="Optional, from the receipt in the app" />
                <Button title={`Yes, record ${formatINR(payNow)} paid`} onPress={confirm} loading={disburse.isPending} disabled={!online || !(payNow > 0) || payNow > due} full />
                <Button title="It didn’t go through" variant="secondary" onPress={() => setOpened(false)} disabled={disburse.isPending} full />
              </View>
            </Card>
          ) : auto ? (
            <Button title={payNow > 0 ? `Pay ${formatINR(payNow)} in ${mode}` : 'Enter an amount'} icon="arrowRight" onPress={openUpi} loading={saveUpi.isPending}
              disabled={!online || !(payNow > 0) || payNow > due || !isUpiId(upi)} full />
          ) : (
            <Button title={payNow > 0 ? `Confirm ${formatINR(payNow)} paid` : 'Enter an amount'} onPress={confirm} loading={disburse.isPending}
              disabled={!online || !(payNow > 0) || payNow > due} full />
          )}
          {payNow > due ? <AppText variant="caption" tone="bad">That's more than the {formatINR(due)} left this week.</AppText> : null}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  guess: { paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center' },
  ib: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 46, paddingVertical: 6 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1 },
  tot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 10 },
  foot: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, borderTopWidth: 1 },
});
