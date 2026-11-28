import { computeWorkerWeeklyStatement } from '@shared/lib/calculators/payroll-calculator';
import type { Attendance, Labour, SalaryAdvance, WeeklyPayment } from '@shared/types';
import { toWeb, type AdvanceRow, type PaymentRow } from '@/features/today/summary';
import { disburseArgs, payStatus, priorArrearsUpdates, weekOverview } from './logic';

const lab = (id: string, name: string, wage: number) => ({
  id, name, daily_wage: wage, role: 'Painter', phone_number: '9', is_active: true, is_deleted: false, deleted_at: null,
  joined_date: '2026-01-01', notes: null, org_id: 'o', user_id: 'u', created_at: '', updated_at: '',
});
const att = (labour: string, date: string, shift: number, wage: number) => ({
  id: `${labour}${date}`, labour_id: labour, date, shift_count: shift, wage_for_day: wage, site_id: 's', is_casual_work: false,
  org_id: 'o', user_id: 'u', notes: null, created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
});
const adv = (id: string, labour: string, amount: number, date: string): AdvanceRow =>
  ({ id, labour_id: labour, amount, date, is_settled: false, payment_mode: 'Cash', reason: null, settled_in_payment_id: null, org_id: 'o', user_id: 'u', created_at: '' }) as AdvanceRow;
const pay = (id: string, labour: string, week: string, payable: number, paid: number): PaymentRow => ({
  id, labour_id: labour, week_start_date: week, week_end_date: week, total_days_worked: 1, total_shifts_worked: 1, gross_salary: payable,
  advances_deducted: 0, previous_pending_balance: 0, total_payable_amount: payable, amount_paid: paid, remaining_pending_balance: Math.max(0, payable - paid),
  net_salary_paid: paid, payment_mode: 'Cash', payment_status: paid >= payable ? 'Paid' : 'Pending', paid_date: null, notes: null, org_id: 'o', user_id: 'u', created_at: '',
} as PaymentRow);

const murugan = lab('m', 'Murugan K', 950);
const W = { start: '2026-11-23', end: '2026-11-29' };
const stmt = (attendance = [att('m', '2026-11-23', 1, 950), att('m', '2026-11-25', 1.5, 1425)], advances: AdvanceRow[] = [], payments: PaymentRow[] = []) =>
  computeWorkerWeeklyStatement(toWeb<Labour>([murugan])[0], W.start, W.end, toWeb<Attendance>(attendance), toWeb<SalaryAdvance>(advances), toWeb<WeeklyPayment>(payments));

describe('disburseArgs', () => {
  const ctx = { paymentId: 'pay-new', orgId: 'o', userId: 'u' };

  it('first payment: new id, amount = what is paid now, advances settled', () => {
    const s = stmt(undefined, [adv('a1', 'm', 1000, '2026-11-24')]);
    expect(s.totalPayableAmount).toBe(2375 - 1000);
    const a = disburseArgs(s, 1375, 'GPay', ctx);
    expect(a).toMatchObject({ p_payment_id: 'pay-new', p_amount_paid_now: 1375, p_total_payable_amount: 1375, p_advances_deducted: 1000, p_advance_ids: ['a1'] });
  });

  it('second payment same week: reuses the row and sends the running total (web behaviour)', () => {
    const s = stmt(undefined, [], [pay('pay-1', 'm', W.start, 2375, 1000)]);
    expect(s.amountPaid).toBe(1000);
    const a = disburseArgs(s, 500, 'Cash', ctx);
    expect(a.p_payment_id).toBe('pay-1');
    expect(a.p_amount_paid_now).toBe(1500);
  });

  it('refuses paying more than is left, or nothing', () => {
    const s = stmt(undefined, [], [pay('pay-1', 'm', W.start, 2375, 2000)]);
    expect(() => disburseArgs(s, 400, 'Cash', ctx)).toThrow(/₹375/);
    expect(() => disburseArgs(s, 0, 'Cash', ctx)).toThrow();
  });
});

describe('status and overview', () => {
  it('labels match the canvas', () => {
    expect(payStatus({ noDues: false, isFullySettled: false, amountPaid: 0 }).label).toBe('To pay');
    expect(payStatus({ noDues: false, isFullySettled: false, amountPaid: 10 }).label).toBe('Part paid');
    expect(payStatus({ noDues: false, isFullySettled: true, amountPaid: 10 }).label).toBe('Paid');
  });
  it('lists painters with something this week, to pay first', () => {
    const { overview, rows } = weekOverview({
      labours: [murugan, lab('s', 'Selvam', 800), lab('z', 'Idle', 700)], weekStart: W.start, weekEnd: W.end,
      attendance: [att('m', '2026-11-23', 1, 950), att('s', '2026-11-23', 1, 800)], advances: [], payments: [pay('p', 's', W.start, 800, 800)],
    });
    expect(rows.map((r) => [r.s.labour.name, r.status.label])).toEqual([['Murugan K', 'To pay'], ['Selvam', 'Paid']]);
    expect(overview.totalNetPayable).toBe(1750);
    expect(overview.totalDisbursed).toBe(800);
  });
});

describe('priorArrearsUpdates (port of web reconcile)', () => {
  it('clears earlier pending weeks oldest first, partly if money runs out', () => {
    const payments = [pay('w1', 'm', '2026-11-09', 1000, 600), pay('w2', 'm', '2026-11-16', 1000, 500), pay('x', 'z', '2026-11-09', 1000, 0)];
    expect(priorArrearsUpdates(payments, 'm', W.start, 600, 900)).toEqual([
      { id: 'w1', remaining_pending_balance: 0, payment_status: 'Paid', notes: 'Arrears cleared' },
      { id: 'w2', remaining_pending_balance: 300, payment_status: 'Pending' },
    ]);
    expect(priorArrearsUpdates(payments, 'm', W.start, 0, 900)).toEqual([]);
  });
});
