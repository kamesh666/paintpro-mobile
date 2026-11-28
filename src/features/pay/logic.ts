/**
 * Weekly pay, built on the shared payroll calculator (same numbers as the web).
 *
 * Saving a payment follows the web exactly: ONE weekly_payments row per painter
 * per week, whose amount_paid is the running total for that week. It is written
 * with the disburse_weekly_payroll RPC (one transaction, advances settled with
 * it). The RPC stores what it is given as amount_paid, so the phone passes the
 * new running total and the week's existing row id. Replaying the same call
 * gives the same row: a double tap can't pay twice.
 */
import { computeWeeklyPayrollOverview } from '@shared/lib/calculators/payroll-calculator';
import type { Attendance, Labour, SalaryAdvance, WeeklyPayment } from '@shared/types';
import type { WorkerWeeklyStatement } from '@shared/types/payroll';
import { toWeb, type AdvanceRow, type PaymentRow } from '@/features/today/summary';
import type { AttendanceRow, LabourRow } from '@/features/attendance/register';
import type { ChipTone } from '@/components/Surfaces';

export type PayStatus = { label: 'To pay' | 'Part paid' | 'Paid' | 'No dues'; tone: ChipTone };

export function payStatus(s: Pick<WorkerWeeklyStatement, 'noDues' | 'isFullySettled' | 'amountPaid'>): PayStatus {
  if (s.noDues) return { label: 'No dues', tone: 'mute' };
  if (s.isFullySettled) return { label: 'Paid', tone: 'ok' };
  if (s.amountPaid > 0) return { label: 'Part paid', tone: 'acc' };
  return { label: 'To pay', tone: 'warn' };
}

export function weekOverview(input: {
  labours: LabourRow[]; weekStart: string; weekEnd: string;
  attendance: AttendanceRow[]; advances: AdvanceRow[]; payments: PaymentRow[];
}) {
  const o = computeWeeklyPayrollOverview(
    toWeb<Labour>(input.labours), input.weekStart, input.weekEnd,
    toWeb<Attendance>(input.attendance), toWeb<SalaryAdvance>(input.advances), toWeb<WeeklyPayment>(input.payments),
  );
  // Painters with nothing this week and nothing owed are left out of the list (web shows them under "no dues").
  const rows = o.statements
    .filter((s) => !s.noDues || s.totalShiftsWorked > 0 || s.amountPaid > 0)
    .map((s) => ({ s, status: payStatus(s) }))
    .sort((a, b) => order(a.status.label) - order(b.status.label) || a.s.labour.name.localeCompare(b.s.labour.name));
  return { overview: o, rows };
}
const order = (l: PayStatus['label']) => ({ 'To pay': 0, 'Part paid': 1, Paid: 2, 'No dues': 3 })[l];

/** One line under a painter's name in the Pay list (canvas: "· ₹2,000 advance"). */
export function payRowNote(s: WorkerWeeklyStatement): string {
  const bits: string[] = [];
  if (s.totalAdvancesToDeduct > 0) bits.push(`₹${s.totalAdvancesToDeduct.toLocaleString('en-IN')} advance`);
  if (s.previousPendingBalance > 0) bits.push(`₹${s.previousPendingBalance.toLocaleString('en-IN')} from last week`);
  if (s.advanceCarriedIn > 0) bits.push(`₹${s.advanceCarriedIn.toLocaleString('en-IN')} advance carried in`);
  if (s.amountPaid > 0 && !s.isFullySettled) bits.push(`₹${s.amountPaid.toLocaleString('en-IN')} paid`);
  return bits.length ? ` · ${bits.join(' · ')}` : '';
}

export type DisburseArgs = {
  p_payment_id: string; p_user_id: string; p_org_id: string; p_labour_id: string;
  p_week_start_date: string; p_week_end_date: string; p_total_days_worked: number; p_total_shifts_worked: number;
  p_gross_salary: number; p_advances_deducted: number; p_previous_pending_balance: number; p_total_payable_amount: number;
  p_amount_paid_now: number; p_payment_mode: string; p_notes?: string; p_advance_ids: string[];
};

/**
 * Arguments for disburse_weekly_payroll. `payNow` is what changes hands now;
 * p_amount_paid_now is the week's running total (see the note at the top).
 */
export function disburseArgs(s: WorkerWeeklyStatement, payNow: number, mode: string, ctx: { paymentId: string; orgId: string; userId: string; notes?: string }): DisburseArgs {
  if (!(payNow > 0)) throw new Error('Enter an amount to pay.');
  const due = Math.max(0, s.totalPayableAmount - s.amountPaid);
  if (payNow > due + 0.001) throw new Error(`That's more than the ₹${due.toLocaleString('en-IN')} left to pay this week.`);
  return {
    p_payment_id: s.existingPayment?.id ?? ctx.paymentId,
    p_user_id: ctx.userId,
    p_org_id: ctx.orgId,
    p_labour_id: s.labour.id,
    p_week_start_date: s.weekStartDate,
    p_week_end_date: s.weekEndDate,
    p_total_days_worked: s.totalDaysWorked,
    p_total_shifts_worked: s.totalShiftsWorked,
    p_gross_salary: s.grossSalary,
    p_advances_deducted: s.totalAdvancesToDeduct,
    p_previous_pending_balance: s.previousPendingBalance,
    p_total_payable_amount: s.totalPayableAmount,
    p_amount_paid_now: Math.round((s.amountPaid + payNow) * 100) / 100,
    p_payment_mode: mode,
    p_notes: ctx.notes?.trim() || undefined,
    p_advance_ids: s.advanceIds,
  };
}

/**
 * Port of the web's reconcilePriorPaymentsForLabour: when this week's payment
 * also clears arrears, earlier weeks' records are marked paid (oldest first).
 * Their amounts don't change; only status / remaining, so the history reads right.
 */
export function priorArrearsUpdates(payments: PaymentRow[], labourId: string, weekStart: string, cumulativePaid: number, previousPending: number) {
  if (cumulativePaid <= 0 || previousPending <= 0) return [];
  const prior = payments
    .filter((p) => p.labour_id === labourId && p.week_start_date < weekStart && (p.payment_status === 'Pending' || Number(p.remaining_pending_balance) > 0))
    .sort((a, b) => a.week_start_date.localeCompare(b.week_start_date));
  let left = Math.min(cumulativePaid, previousPending);
  const out: { id: string; remaining_pending_balance: number; payment_status: 'Paid' | 'Pending'; notes?: string }[] = [];
  for (const p of prior) {
    const due = Math.max(0, Number(p.remaining_pending_balance));
    if (left >= due || due <= 0) {
      out.push({ id: p.id, remaining_pending_balance: 0, payment_status: 'Paid', notes: p.notes ? `${p.notes} (Arrears cleared)` : 'Arrears cleared' });
      left -= due;
    } else if (left > 0) {
      const rem = Math.max(0, Math.round((due - left) * 100) / 100);
      out.push({ id: p.id, remaining_pending_balance: rem, payment_status: rem <= 0 ? 'Paid' : 'Pending' });
      left = 0;
    }
  }
  return out;
}
