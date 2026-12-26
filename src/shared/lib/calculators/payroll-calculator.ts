import { Labour, Attendance, SalaryAdvance, WeeklyPayment, PaymentMode, PaymentStatus } from '../../types';
import { WorkerWeeklyStatement, WeeklyPayrollOverviewSummary, DuplicatePaymentGroup } from '../../types/payroll';
import { getMondayAndSundayOfWeek, getNextWeek, formatWeekLabel, isCurrentWeek } from '../../utils/dateUtils';

const round2 = (n: number) => Math.round(Number(n || 0) * 100) / 100;

/**
 * Derives exact Monday–Sunday boundaries and display labels for a given reference date
 */
export function calculateWeekRange(referenceDate: Date | string = new Date()): {
  weekStartDate: string;
  weekEndDate: string;
  weekLabel: string;
  isCurrent: boolean;
} {
  const { monday, sunday } = getMondayAndSundayOfWeek(referenceDate);
  return {
    weekStartDate: monday,
    weekEndDate: sunday,
    weekLabel: formatWeekLabel(monday, sunday),
    isCurrent: isCurrentWeek(monday, sunday),
  };
}

/**
 * Resolves payment status and remaining arrears based on total payable vs actual amount paid
 */
export function resolvePaymentStatus(
  totalPayable: number,
  amountPaid: number
): {
  status: PaymentStatus;
  remainingBalance: number;
  isFullySettled: boolean;
} {
  const roundedPayable = round2(totalPayable);
  const roundedPaid = round2(amountPaid);
  const remaining = Math.max(0, round2(roundedPayable - roundedPaid));
  const isFullySettled = roundedPayable <= 0 || remaining <= 0;
  return {
    status: isFullySettled ? 'Paid' : 'Pending',
    remainingBalance: remaining,
    isFullySettled,
  };
}

/**
 * Cash actually handed over in a weekly payment record.
 *
 * `amount_paid` is the real figure. Very old records only have `net_salary_paid`
 * (and a 'Paid' status); a 'Pending' record with no amount_paid paid nothing.
 */
export function paymentAmountPaid(p: Partial<WeeklyPayment> | null | undefined): number {
  if (!p) return 0;
  const paid = Number(p.amount_paid ?? NaN);
  if (Number.isFinite(paid) && paid > 0) return paid;
  if (p.payment_status === 'Paid') {
    const legacy = Number(p.net_salary_paid ?? p.total_payable_amount ?? 0);
    return Number.isFinite(legacy) ? Math.max(0, legacy) : 0;
  }
  return 0;
}

const paymentKey = (p: Pick<WeeklyPayment, 'labour_id' | 'week_start_date'>) => `${p.labour_id}__${p.week_start_date}`;

/** True when `a` should be kept over `b` as the single record for a painter's week. */
function preferPayment(a: WeeklyPayment, b: WeeklyPayment): boolean {
  const pa = paymentAmountPaid(a);
  const pb = paymentAmountPaid(b);
  if (pa !== pb) return pa > pb;
  return String(a.created_at || '') > String(b.created_at || '');
}

/**
 * Groups payment records that share a painter and week.
 * Only groups with more than one record are returned, newest week first.
 */
export function groupDuplicateWeeklyPayments(payments: WeeklyPayment[] = []): DuplicatePaymentGroup[] {
  const groups = new Map<string, WeeklyPayment[]>();
  for (const p of payments) {
    if (!p || !p.labour_id || !p.week_start_date) continue;
    const key = paymentKey(p);
    const list = groups.get(key);
    if (list) list.push(p);
    else groups.set(key, [p]);
  }
  const result: DuplicatePaymentGroup[] = [];
  groups.forEach((records, key) => {
    // The same id twice (local + cloud copy) is not a real duplicate.
    const unique = Array.from(new Map(records.map(r => [r.id, r])).values());
    if (unique.length < 2) return;
    const sorted = [...unique].sort((a, b) => (preferPayment(a, b) ? -1 : preferPayment(b, a) ? 1 : 0));
    result.push({
      key,
      labourId: sorted[0].labour_id,
      weekStartDate: sorted[0].week_start_date,
      weekEndDate: sorted[0].week_end_date,
      records: sorted,
      suggestedKeepId: sorted[0].id,
    });
  });
  return result.sort((a, b) => (a.weekStartDate < b.weekStartDate ? 1 : a.weekStartDate > b.weekStartDate ? -1 : 0));
}

/**
 * Returns one payment record per painter per week. When a week has several records
 * (a double save), the one with the largest amount paid is used (latest on a tie).
 */
export function dedupeWeeklyPayments(payments: WeeklyPayment[] = []): WeeklyPayment[] {
  const best = new Map<string, WeeklyPayment>();
  const loose: WeeklyPayment[] = [];
  for (const p of payments) {
    if (!p) continue;
    if (!p.labour_id || !p.week_start_date) {
      loose.push(p);
      continue;
    }
    const key = paymentKey(p);
    const current = best.get(key);
    if (!current || preferPayment(p, current)) best.set(key, p);
  }
  return [...best.values(), ...loose];
}

const mondayCache = new Map<string, string>();
const mondayOf = (date: string) => {
  const key = String(date).slice(0, 10);
  let m = mondayCache.get(key);
  if (!m) {
    m = getMondayAndSundayOfWeek(key).monday;
    mondayCache.set(key, m);
  }
  return m;
};

/** The day an advance counts against pay: the day it was given, or the Monday of the later week chosen for it. */
export const advanceDay = (a: Pick<SalaryAdvance, 'date' | 'deduct_week'>): string =>
  a.deduct_week && a.deduct_week > a.date ? a.deduct_week : a.date;

/** Monday of the week an advance is taken back in. */
export const advanceWeek = (a: Pick<SalaryAdvance, 'date' | 'deduct_week'>): string => mondayOf(advanceDay(a));

/**
 * Weeks (Mondays) an advance can be taken back in, soonest first. Empty when it can't move:
 * a later week is already paid, so moving it would change pay that is finished.
 * A week that is part paid is offered only if the advance still fits in what is left to pay;
 * otherwise it would count as overpaid and never come back. move_advance_week checks the same.
 */
export function advanceWeekChoices(
  advance: SalaryAdvance,
  labour: Labour,
  attendanceList: Attendance[],
  advancesList: SalaryAdvance[],
  weeklyPaymentsList: WeeklyPayment[],
  today: string
): string[] {
  const given = mondayOf(advance.date);
  const current = advanceWeek(advance);
  const lastPaid = weeklyPaymentsList
    .filter(p => p.labour_id === labour.id && paymentAmountPaid(p) > 0)
    .reduce((m, p) => (p.week_start_date > m ? p.week_start_date : m), '');
  if (lastPaid > current) return [];

  const thisWeek = mondayOf(today);
  const nearest = current < thisWeek ? current : thisWeek;
  const start = [given, lastPaid, nearest].sort()[2];
  const last = getNextWeeks(thisWeek > start ? thisWeek : start, 4);
  const weeks: string[] = [];
  for (let w = start; w <= last; w = getNextWeeks(w, 1)) weeks.push(w);
  if (!weeks.includes(current)) weeks.push(current);

  return weeks.sort().filter(w => {
    if (w === current || w !== lastPaid) return true;
    const st = computeWorkerWeeklyStatement(labour, w, getMondayAndSundayOfWeek(w).sunday, attendanceList, advancesList, weeklyPaymentsList);
    return Number(advance.amount || 0) <= st.remainingPendingBalance;
  });
}

const getNextWeeks = (monday: string, n: number) => {
  let w = monday;
  for (let i = 0; i < n; i++) w = getNextWeek(w).monday;
  return w;
};

export interface WorkerLedgerResult {
  /** Signed balance at the start of the target week (+ owed to painter, − advance to recover). */
  balance: number;
  /** Salary recorded as paid beyond what was due at the time (not recovered automatically). */
  overpaid: number;
}

/**
 * Week-by-week running balance for one painter, before `targetWeekStartDate`.
 *
 * For each earlier week, in order:  balance += wages − advances;
 * then that week's salary payment reduces the balance, but only down to zero.
 *
 * So an advance bigger than the wages carries forward (negative balance) and is
 * recovered from later wages, while a salary record larger than what was due
 * (often an old double-counted record) is reported as `overpaid` instead of
 * silently turning into a debt the painter owes.
 */
export function calculateWorkerLedger(
  labourId: string,
  targetWeekStartDate: string,
  attendanceList: Attendance[] = [],
  advancesList: SalaryAdvance[] = [],
  weeklyPaymentsList: WeeklyPayment[] = []
): WorkerLedgerResult {
  if (!labourId || !targetWeekStartDate) return { balance: 0, overpaid: 0 };

  const weeks = new Map<string, { net: number; paid: number }>();
  const week = (k: string) => {
    let w = weeks.get(k);
    if (!w) {
      w = { net: 0, paid: 0 };
      weeks.set(k, w);
    }
    return w;
  };

  for (const a of attendanceList) {
    if (a.labour_id !== labourId || a.date >= targetWeekStartDate) continue;
    week(mondayOf(a.date)).net += Number(a.wage_for_day || 0);
  }
  for (const a of advancesList) {
    if (a.labour_id !== labourId || advanceDay(a) >= targetWeekStartDate) continue;
    week(advanceWeek(a)).net -= Number(a.amount || 0);
  }
  for (const p of dedupeWeeklyPayments(
    weeklyPaymentsList.filter(p => p.labour_id === labourId && p.week_start_date < targetWeekStartDate)
  )) {
    week(mondayOf(p.week_start_date)).paid += paymentAmountPaid(p);
  }

  let balance = 0;
  let overpaid = 0;
  for (const key of Array.from(weeks.keys()).sort()) {
    const w = weeks.get(key)!;
    balance += w.net;
    const applied = Math.min(w.paid, Math.max(0, balance));
    balance -= applied;
    overpaid += w.paid - applied;
  }
  return { balance: round2(balance), overpaid: round2(overpaid) };
}

/** Signed balance at the start of a week (see calculateWorkerLedger). */
export function calculateWorkerOpeningBalance(
  labourId: string,
  targetWeekStartDate: string,
  attendanceList: Attendance[] = [],
  advancesList: SalaryAdvance[] = [],
  weeklyPaymentsList: WeeklyPayment[] = []
): number {
  return calculateWorkerLedger(labourId, targetWeekStartDate, attendanceList, advancesList, weeklyPaymentsList).balance;
}

/**
 * Salary pending from earlier weeks (never negative). Kept for older callers;
 * use `calculateWorkerOpeningBalance` when a carried advance matters.
 */
export function calculateWorkerPreviousPendingBalance(
  labourId: string,
  targetWeekStartDate: string,
  attendanceList: Attendance[] = [],
  advancesList: SalaryAdvance[] = [],
  weeklyPaymentsList: WeeklyPayment[] = []
): number {
  return Math.max(
    0,
    calculateWorkerOpeningBalance(labourId, targetWeekStartDate, attendanceList, advancesList, weeklyPaymentsList)
  );
}

/**
 * Weekly statement for one painter across all sites.
 *
 *   B  opening balance (signed, see calculateWorkerOpeningBalance)
 *   G  wages earned Mon–Sun
 *   A  advances taken back this week (given Mon–Sun, or moved here with deduct_week)
 *   T  = B + G − A
 *   Payable = max(0, T); a negative T is an advance carried into next week.
 *   Remaining = max(0, Payable − paid this week)
 */
export function computeWorkerWeeklyStatement(
  labour: Labour,
  weekStartDate: string,
  weekEndDate: string,
  attendanceList: Attendance[],
  advancesList: SalaryAdvance[],
  weeklyPaymentsList: WeeklyPayment[]
): WorkerWeeklyStatement {
  const weekAttendance = attendanceList.filter(
    a => a.labour_id === labour.id && a.date >= weekStartDate && a.date <= weekEndDate
  );
  const totalShiftsWorked = weekAttendance.reduce((sum, a) => sum + Number(a.shift_count || 0), 0);
  const totalDaysWorked = weekAttendance.length;
  const grossSalary = round2(weekAttendance.reduce((sum, a) => sum + Number(a.wage_for_day || 0), 0));

  // Advances that count against this week: given in it, or moved to it.
  const weekAdvances = advancesList.filter(
    a => a.labour_id === labour.id && advanceDay(a) >= weekStartDate && advanceDay(a) <= weekEndDate
  );
  // Already given, but put off to a later week: shown, not deducted, and not settled by this week's payment.
  const laterAdvances = advancesList.filter(
    a => a.labour_id === labour.id && a.date <= weekEndDate && advanceDay(a) > weekEndDate
  );
  const totalAdvancesToDeduct = round2(weekAdvances.reduce((sum, a) => sum + Number(a.amount || 0), 0));

  // Older advances still flagged unsettled are already inside the opening balance;
  // they are listed (and marked settled on payment) for bookkeeping only.
  const olderUnsettled = advancesList.filter(
    a => a.labour_id === labour.id && !a.is_settled && advanceDay(a) < weekStartDate
  );
  const unsettledAdvances = [...weekAdvances, ...olderUnsettled];
  const advanceIds = unsettledAdvances.map(a => a.id);

  const weekRecords = weeklyPaymentsList.filter(
    p => p.labour_id === labour.id && p.week_start_date === weekStartDate
  );
  const existingPayment = dedupeWeeklyPayments(weekRecords)[0] || null;
  const duplicateRecordCount = Math.max(0, new Set(weekRecords.map(r => r.id)).size - 1);

  const openingBalance = calculateWorkerOpeningBalance(
    labour.id,
    weekStartDate,
    attendanceList,
    advancesList,
    weeklyPaymentsList
  );
  const previousPendingBalance = Math.max(0, openingBalance);
  const advanceCarriedIn = Math.max(0, -openingBalance);

  const balanceBeforePayment = round2(openingBalance + grossSalary - totalAdvancesToDeduct);
  const totalPayableAmount = Math.max(0, balanceBeforePayment);

  const amountPaid = round2(paymentAmountPaid(existingPayment));
  // Same rule as the ledger: a payment settles what is due; anything above that is an
  // overpayment to check, not an advance the painter owes.
  const applied = Math.min(amountPaid, totalPayableAmount);
  const overpaidThisWeek = round2(amountPaid - applied);
  const closingBalance = round2(balanceBeforePayment - applied);
  const remainingPendingBalance = Math.max(0, closingBalance);
  const advanceCarriedForward = Math.max(0, -closingBalance);

  const noDues = totalPayableAmount <= 0;
  const isFullySettled = noDues || remainingPendingBalance <= 0;
  const paymentStatus: PaymentStatus = isFullySettled ? 'Paid' : 'Pending';

  return {
    labour,
    weekStartDate,
    weekEndDate,
    weekAttendance,
    totalShiftsWorked,
    totalDaysWorked,
    grossSalary,
    unsettledAdvances,
    laterAdvances,
    totalAdvancesToDeduct,
    advanceIds,
    openingBalance,
    previousPendingBalance,
    advanceCarriedIn,
    totalPayableAmount,
    amountPaid,
    remainingPendingBalance,
    advanceCarriedForward,
    closingBalance,
    overpaidThisWeek,
    noDues,
    paymentStatus,
    isFullySettled,
    existingPayment,
    duplicateRecordCount,
    paidDate: existingPayment?.paid_date || null,
    paymentMode: (existingPayment?.payment_mode as PaymentMode) || null,
    notes: existingPayment?.notes || null,
  };
}

/**
 * How much of a worker's advances can come off this week: what comes off now, the most that can,
 * and whether it is final because a later week is paid. set_advance_take_back checks the same.
 */
export function takeBackRange(s: WorkerWeeklyStatement, weeklyPaymentsList: WeeklyPayment[]): { now: number; max: number; locked: boolean } {
  const now = s.totalAdvancesToDeduct;
  const total = round2(now + s.laterAdvances.reduce((t, a) => t + Number(a.amount || 0), 0));
  return {
    now,
    // Once part is paid, only what is left to pay can still be taken.
    max: s.amountPaid > 0 ? Math.min(total, round2(now + s.remainingPendingBalance)) : total,
    locked: weeklyPaymentsList.some(
      p => p.labour_id === s.labour.id && p.week_start_date > s.weekStartDate && paymentAmountPaid(p) > 0
    ),
  };
}

/** What would be left to pay this week if `take` came off instead of the current advances. */
export const dueIfTaken = (s: WorkerWeeklyStatement, take: number): number =>
  Math.max(0, round2(Math.max(0, s.openingBalance + s.grossSalary - take) - s.amountPaid));

/**
 * Crew summary and statements for one week.
 */
export function computeWeeklyPayrollOverview(
  labours: Labour[],
  weekStartDate: string,
  weekEndDate: string,
  attendanceList: Attendance[],
  advancesList: SalaryAdvance[],
  weeklyPaymentsList: WeeklyPayment[],
  searchQuery = ''
): WeeklyPayrollOverviewSummary {
  const activeLabours = labours.filter(l => l.is_active && !l.is_deleted);
  const weekLabel = formatWeekLabel(weekStartDate, weekEndDate);
  const q = searchQuery.trim().toLowerCase();

  const statements = activeLabours
    .map(labour =>
      computeWorkerWeeklyStatement(labour, weekStartDate, weekEndDate, attendanceList, advancesList, weeklyPaymentsList)
    )
    .filter(stmt => {
      if (!q) return true;
      return (
        stmt.labour.name.toLowerCase().includes(q) ||
        (stmt.labour.role || '').toLowerCase().includes(q) ||
        (!!stmt.labour.phone_number && stmt.labour.phone_number.includes(q))
      );
    });

  const sum = (f: (s: WorkerWeeklyStatement) => number) => round2(statements.reduce((t, s) => t + f(s), 0));

  // A painter "needs paying" this week only if something is payable.
  const withDues = statements.filter(st => !st.noDues);

  return {
    weekStartDate,
    weekEndDate,
    weekLabel,
    totalCrewCount: activeLabours.length,
    activeWorkersCount: statements.filter(st => st.totalShiftsWorked > 0 || st.totalPayableAmount > 0).length,
    totalShiftsWorked: sum(s => s.totalShiftsWorked),
    totalGrossEarned: sum(s => s.grossSalary),
    totalAdvancesDeducted: sum(s => s.totalAdvancesToDeduct),
    totalPastPendingArrears: sum(s => s.previousPendingBalance),
    totalAdvanceCarriedIn: sum(s => s.advanceCarriedIn),
    totalNetPayable: sum(s => s.totalPayableAmount),
    totalDisbursed: sum(s => s.amountPaid),
    totalRemainingPending: sum(s => s.remainingPendingBalance),
    totalAdvanceCarriedForward: sum(s => s.advanceCarriedForward),
    totalOverpaid: sum(s => s.overpaidThisWeek),
    fullyPaidCount: withDues.filter(st => st.isFullySettled).length,
    pendingCount: withDues.filter(st => !st.isFullySettled).length,
    noDuesCount: statements.filter(st => st.noDues).length,
    duplicateRecordCount: statements.reduce((t, s) => t + s.duplicateRecordCount, 0),
    statements,
  };
}
