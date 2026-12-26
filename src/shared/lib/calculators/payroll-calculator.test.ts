import type { Attendance, SalaryAdvance, WeeklyPayment } from '../../types';
import type { Labour } from '../../types';
import {
  advanceWeekChoices,
  calculateWeekRange,
  calculateWorkerLedger,
  calculateWorkerOpeningBalance,
  calculateWorkerPreviousPendingBalance,
  computeWeeklyPayrollOverview,
  computeWorkerWeeklyStatement,
  dueIfTaken,
  takeBackRange,
  dedupeWeeklyPayments,
  groupDuplicateWeeklyPayments,
  paymentAmountPaid,
  resolvePaymentStatus,
} from './payroll-calculator';

const att = (labour_id: string, date: string, wage_for_day: number) =>
  ({ labour_id, date, wage_for_day }) as Attendance;
const adv = (labour_id: string, date: string, amount: number) =>
  ({ labour_id, date, amount }) as SalaryAdvance;
const pay = (id: string, labour_id: string, week_start_date: string, amount_paid: number, created_at = '2026-01-01') =>
  ({ id, labour_id, week_start_date, amount_paid, payment_status: 'Paid', created_at }) as WeeklyPayment;
const L1 = { id: 'L1', name: 'Ravi', role: 'Painter', is_active: true, is_deleted: false } as Labour;

describe('calculateWeekRange', () => {
  it('snaps any day to its Monday–Sunday week', () => {
    // 2026-10-03 is a Saturday
    const r = calculateWeekRange('2026-10-03');
    expect(r.weekStartDate).toBe('2026-09-28');
    expect(r.weekEndDate).toBe('2026-10-04');
  });

  it('maps Sunday back to the preceding Monday', () => {
    expect(calculateWeekRange('2026-10-04').weekStartDate).toBe('2026-09-28');
  });
});

describe('resolvePaymentStatus', () => {
  it('marks full payment as Paid', () => {
    expect(resolvePaymentStatus(5000, 5000)).toEqual({ status: 'Paid', remainingBalance: 0, isFullySettled: true });
  });

  it('carries the shortfall as remaining balance', () => {
    expect(resolvePaymentStatus(5000, 3200.5)).toEqual({ status: 'Pending', remainingBalance: 1799.5, isFullySettled: false });
  });

  it('never reports a negative balance on overpayment', () => {
    expect(resolvePaymentStatus(1000, 1500).remainingBalance).toBe(0);
  });

  it('treats zero payable as settled', () => {
    expect(resolvePaymentStatus(0, 0).status).toBe('Paid');
  });
});

describe('calculateWorkerPreviousPendingBalance', () => {
  const week = '2026-09-28';

  it('is gross − advances − salary paid for prior dates only', () => {
    const balance = calculateWorkerPreviousPendingBalance(
      'L1',
      week,
      [att('L1', '2026-09-21', 800), att('L1', '2026-09-22', 800), att('L1', '2026-09-28', 800)],
      [adv('L1', '2026-09-22', 300)],
      [pay('p1', 'L1', '2026-09-21', 1000)],
    );
    expect(balance).toBe(300);
  });

  it('is zero when prior weeks are fully settled', () => {
    expect(
      calculateWorkerPreviousPendingBalance('L1', week, [att('L1', '2026-09-21', 800)], [], [pay('p1', 'L1', '2026-09-21', 800)]),
    ).toBe(0);
  });

  it('ignores other workers and never goes below zero (pending view)', () => {
    expect(
      calculateWorkerPreviousPendingBalance('L1', week, [att('L1', '2026-09-21', 500), att('L2', '2026-09-21', 9000)], [adv('L1', '2026-09-21', 900)]),
    ).toBe(0);
  });

  it('counts a duplicated payment record only once', () => {
    expect(
      calculateWorkerPreviousPendingBalance(
        'L1',
        week,
        [att('L1', '2026-09-21', 1000)],
        [],
        [pay('p1', 'L1', '2026-09-21', 400), pay('p1', 'L1', '2026-09-21', 400)],
      ),
    ).toBe(600);
  });
});

describe('paymentAmountPaid', () => {
  it('uses amount_paid when present', () => {
    expect(paymentAmountPaid({ amount_paid: 900, net_salary_paid: 4000, payment_status: 'Pending' })).toBe(900);
  });
  it('falls back to net_salary_paid only for legacy Paid rows', () => {
    expect(paymentAmountPaid({ amount_paid: 0, net_salary_paid: 2700, payment_status: 'Paid' })).toBe(2700);
    expect(paymentAmountPaid({ amount_paid: 0, net_salary_paid: 4050, payment_status: 'Pending' })).toBe(0);
  });
});

describe('duplicate payment records', () => {
  const rows = [
    pay('a', 'L1', '2026-09-07', 12150, '2026-09-07'),
    pay('b', 'L1', '2026-09-07', 12150, '2026-09-13'),
    pay('c', 'L1', '2026-09-07', 7650, '2026-09-13'),
    pay('d', 'L1', '2026-09-14', 900),
    pay('d', 'L1', '2026-09-14', 900),
  ];

  it('keeps one record per painter per week (largest paid, newest on tie)', () => {
    const kept = dedupeWeeklyPayments(rows);
    expect(kept.map(r => r.id).sort()).toEqual(['b', 'd']);
  });

  it('groups real duplicates only (same id twice is not one)', () => {
    const groups = groupDuplicateWeeklyPayments(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0].records.map(r => r.id)).toEqual(['b', 'a', 'c']);
    expect(groups[0].suggestedKeepId).toBe('b');
  });

  it('counts a week paid twice only once in the opening balance', () => {
    const b = calculateWorkerOpeningBalance(
      'L1',
      '2026-09-14',
      [att('L1', '2026-09-08', 12150)],
      [],
      rows,
    );
    expect(b).toBe(0);
  });
});

describe('advance bigger than the week (carry forward)', () => {
  // Earned 750, advance 1,560 in the same week → 810 to recover next week.
  const attendance = [att('L1', '2026-09-29', 750), att('L1', '2026-10-06', 1500)];
  const advances = [adv('L1', '2026-09-30', 1560)];

  it('shows no dues and carries the leftover advance', () => {
    const st = computeWorkerWeeklyStatement(L1, '2026-09-28', '2026-10-04', attendance, advances, []);
    expect(st.totalPayableAmount).toBe(0);
    expect(st.noDues).toBe(true);
    expect(st.advanceCarriedForward).toBe(810);
  });

  it('recovers it from the next week', () => {
    expect(calculateWorkerOpeningBalance('L1', '2026-10-05', attendance, advances, [])).toBe(-810);
    const st = computeWorkerWeeklyStatement(L1, '2026-10-05', '2026-10-11', attendance, advances, []);
    expect(st.advanceCarriedIn).toBe(810);
    expect(st.totalPayableAmount).toBe(690);
  });
});

describe('weekly statement', () => {
  it('payable = opening + gross − advances, then remaining after payment', () => {
    const st = computeWorkerWeeklyStatement(
      L1,
      '2026-09-28',
      '2026-10-04',
      [att('L1', '2026-09-22', 1000), att('L1', '2026-09-29', 2000)],
      [adv('L1', '2026-09-30', 500)],
      [pay('p1', 'L1', '2026-09-21', 600), pay('p2', 'L1', '2026-09-28', 2000)],
    );
    expect(st.previousPendingBalance).toBe(400);
    expect(st.totalPayableAmount).toBe(1900);
    expect(st.amountPaid).toBe(2000);
    expect(st.remainingPendingBalance).toBe(0);
    expect(st.overpaidThisWeek).toBe(100);
    expect(st.advanceCarriedForward).toBe(0);
    expect(st.isFullySettled).toBe(true);
  });

  it('ignores stored (possibly wrong) remaining balances on old records', () => {
    const stale = { ...pay('p', 'L1', '2026-09-28', 500), payment_status: 'Paid', remaining_pending_balance: 0 } as WeeklyPayment;
    const st = computeWorkerWeeklyStatement(L1, '2026-09-28', '2026-10-04', [att('L1', '2026-09-29', 2000)], [], [stale]);
    expect(st.remainingPendingBalance).toBe(1500);
    expect(st.paymentStatus).toBe('Pending');
  });
});

describe('weekly overview', () => {
  it('net payable equals gross − advances + carried balances, and no-dues painters are not "paid"', () => {
    const L2 = { ...L1, id: 'L2', name: 'Bala' } as Labour;
    const o = computeWeeklyPayrollOverview(
      [L1, L2],
      '2026-09-28',
      '2026-10-04',
      [att('L1', '2026-09-29', 3000), att('L2', '2026-09-29', 750)],
      [adv('L2', '2026-09-30', 1560)],
      [],
    );
    expect(o.totalGrossEarned).toBe(3750);
    expect(o.totalAdvancesDeducted).toBe(1560);
    expect(o.totalNetPayable).toBe(3000);
    expect(o.totalAdvanceCarriedForward).toBe(810);
    expect(o.totalNetPayable - o.totalAdvanceCarriedForward).toBe(o.totalGrossEarned - o.totalAdvancesDeducted);
    expect(o.noDuesCount).toBe(1);
    expect(o.fullyPaidCount).toBe(0);
    expect(o.pendingCount).toBe(1);
  });
});

describe('ledger with over-recorded payments', () => {
  it('does not turn an inflated old payment record into a debt', () => {
    // Week of 14 Sep earned 4,050 but the record says 16,200 paid.
    const r = calculateWorkerLedger(
      'L1',
      '2026-09-28',
      [att('L1', '2026-09-15', 4050), att('L1', '2026-09-22', 3000)],
      [],
      [pay('p1', 'L1', '2026-09-14', 16200)],
    );
    expect(r.overpaid).toBe(12150);
    expect(r.balance).toBe(3000);
  });

  it('still carries a real advance across weeks', () => {
    const r = calculateWorkerLedger(
      'L1',
      '2026-10-05',
      [att('L1', '2026-09-22', 1000), att('L1', '2026-09-29', 750)],
      [adv('L1', '2026-09-23', 200), adv('L1', '2026-09-30', 1560)],
      [pay('p1', 'L1', '2026-09-21', 800)],
    );
    expect(r).toEqual({ balance: -810, overpaid: 0 });
  });
});

describe('advance taken back in a later week', () => {
  // The owner's own example: 9 shifts, two advances, ₹3,000 already paid.
  const W = ['2026-12-21', '2026-12-28', '2027-01-04'];
  const attendance = [att('L1', '2026-12-21', 7200), att('L1', '2026-12-29', 5000)];
  const given = [
    { ...adv('L1', '2026-12-22', 200), id: 'a1' },
    { ...adv('L1', '2026-12-23', 1500), id: 'a2' },
  ] as SalaryAdvance[];
  const moved = given.map(a => ({ ...a, deduct_week: W[1] })) as SalaryAdvance[];
  const paid = [pay('p1', 'L1', W[0], 3000)];

  it('leaves the week it was given and comes off the chosen one', () => {
    expect(computeWorkerWeeklyStatement(L1, W[0], '2026-12-27', attendance, given, paid).remainingPendingBalance).toBe(2500);
    const st = computeWorkerWeeklyStatement(L1, W[0], '2026-12-27', attendance, moved, paid);
    expect(st).toMatchObject({ totalAdvancesToDeduct: 0, totalPayableAmount: 7200, remainingPendingBalance: 4200, advanceIds: [] });
    expect(st.laterAdvances.map(a => a.id)).toEqual(['a1', 'a2']);
    const next = computeWorkerWeeklyStatement(L1, W[1], '2027-01-03', attendance, moved, [pay('p1', 'L1', W[0], 7200)]);
    expect(next).toMatchObject({ openingBalance: 0, totalAdvancesToDeduct: 1700, totalPayableAmount: 3300, advanceIds: ['a1', 'a2'] });
  });

  it('ends at the same balance either way', () => {
    expect(calculateWorkerOpeningBalance('L1', W[2], attendance, moved, paid)).toBe(
      calculateWorkerOpeningBalance('L1', W[2], attendance, given, paid)
    );
  });

  it('ignores a week before the advance was given', () => {
    const odd = [{ ...given[1], deduct_week: '2026-12-14' }] as SalaryAdvance[];
    expect(computeWorkerWeeklyStatement(L1, W[0], '2026-12-27', attendance, odd, []).totalAdvancesToDeduct).toBe(1500);
  });

  it('offers this week and the next four', () => {
    const c = advanceWeekChoices(given[1], L1, attendance, given, paid, '2026-12-26');
    expect(c).toEqual(['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18']);
  });

  it('can come back to a part-paid week only while it still fits', () => {
    expect(advanceWeekChoices(moved[1], L1, attendance, moved, paid, '2026-12-26')[0]).toBe(W[0]);
    const full = [pay('p1', 'L1', W[0], 7200)];
    expect(advanceWeekChoices(moved[1], L1, attendance, moved, full, '2026-12-26')[0]).toBe(W[1]);
  });

  it('cannot move once a later week is paid', () => {
    const later = [...paid, pay('p2', 'L1', W[1], 100)];
    expect(advanceWeekChoices(given[1], L1, attendance, given, later, '2026-12-30')).toEqual([]);
  });
});

describe('taking back part of the advances', () => {
  const attendance = [att('L1', '2026-12-21', 7200)];
  const advances = [adv('L1', '2026-12-22', 200), adv('L1', '2026-12-23', 1500)];
  const st = (list: SalaryAdvance[], payments: WeeklyPayment[]) =>
    computeWorkerWeeklyStatement(L1, '2026-12-21', '2026-12-27', attendance, list, payments);
  const part = [pay('p1', 'L1', '2026-12-21', 3000)];

  it('shows what is left to pay for the amount typed', () => {
    const s = st(advances, part);
    expect(takeBackRange(s, part)).toEqual({ now: 1700, max: 1700, locked: false });
    expect(dueIfTaken(s, 1700)).toBe(s.remainingPendingBalance);
    expect(dueIfTaken(s, 500)).toBe(3700);
    expect(dueIfTaken(st(advances, []), 9000)).toBe(0);
  });

  it('counts what was put off, up to what is left to pay', () => {
    const split = [advances[0], adv('L1', '2026-12-23', 300), { ...adv('L1', '2026-12-23', 1200), deduct_week: '2026-12-28' }] as SalaryAdvance[];
    expect(takeBackRange(st(split, part), part)).toEqual({ now: 500, max: 1700, locked: false });
    const nearly = [pay('p1', 'L1', '2026-12-21', 6600)];
    expect(takeBackRange(st(split, nearly), nearly).max).toBe(600);
  });

  it('is final once a later week is paid', () => {
    const later = [...part, pay('p2', 'L1', '2026-12-28', 100)];
    expect(takeBackRange(st(advances, later), later).locked).toBe(true);
  });
});
