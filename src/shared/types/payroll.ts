import { Labour, Attendance, SalaryAdvance, WeeklyPayment, PaymentMode, PaymentStatus } from './index';

export interface WorkerWeeklyStatement {
  labour: Labour;
  weekStartDate: string; // YYYY-MM-DD
  weekEndDate: string; // YYYY-MM-DD
  weekAttendance: Attendance[];
  totalShiftsWorked: number;
  totalDaysWorked: number;
  grossSalary: number; // G
  unsettledAdvances: SalaryAdvance[];
  /** Given by the end of this week but put off to a later one. */
  laterAdvances: SalaryAdvance[];
  totalAdvancesToDeduct: number; // A
  advanceIds: string[];
  /** Signed balance at the start of the week: + salary owed, − advance still to recover. */
  openingBalance: number; // B
  previousPendingBalance: number; // max(0, B)
  advanceCarriedIn: number; // max(0, −B)
  totalPayableAmount: number; // max(0, B + G − A)
  amountPaid: number; // P
  remainingPendingBalance: number; // max(0, payable − P)
  /** Advance still to recover after this week (advances bigger than wages + dues). */
  advanceCarriedForward: number;
  closingBalance: number; // B + G − A − P (signed)
  /** Paid above what was due this week (flag for review; not treated as an advance). */
  overpaidThisWeek: number;
  /** Nothing payable this week (no wages, or wages fully covered by advances). */
  noDues: boolean;
  paymentStatus: PaymentStatus; // 'Paid' | 'Pending'
  isFullySettled: boolean;
  existingPayment?: WeeklyPayment | null;
  /** Extra payment records saved for this painter + week (double saves). */
  duplicateRecordCount: number;
  paidDate?: string | null;
  paymentMode?: PaymentMode | null;
  notes?: string | null;
}

export interface WeeklyPayrollOverviewSummary {
  weekStartDate: string;
  weekEndDate: string;
  weekLabel: string;
  totalCrewCount: number;
  activeWorkersCount: number;
  totalShiftsWorked: number;
  totalGrossEarned: number;
  totalAdvancesDeducted: number;
  totalPastPendingArrears: number;
  totalAdvanceCarriedIn: number;
  totalNetPayable: number;
  totalDisbursed: number;
  totalRemainingPending: number;
  totalAdvanceCarriedForward: number;
  /** Recorded as paid above what was due (usually a wrong or duplicated record). */
  totalOverpaid: number;
  /** Painters with something payable who are fully paid. */
  fullyPaidCount: number;
  pendingCount: number;
  noDuesCount: number;
  duplicateRecordCount: number;
  statements: WorkerWeeklyStatement[];
}

export interface DisburseWeeklyPayrollParams {
  paymentId?: string;
  orgId?: string;
  userId?: string;
  labourId: string;
  weekStartDate: string;
  weekEndDate: string;
  totalDaysWorked: number;
  totalShiftsWorked: number;
  grossSalary: number;
  advancesDeducted: number;
  previousPendingBalance: number;
  totalPayableAmount: number;
  amountPaidNow: number;
  paymentMode: PaymentMode;
  notes?: string;
  advanceIds: string[];
}

/** Several payment records saved for the same painter and week. */
export interface DuplicatePaymentGroup {
  key: string;
  labourId: string;
  weekStartDate: string;
  weekEndDate: string;
  /** Best guess first (largest amount paid, newest on a tie). */
  records: WeeklyPayment[];
  suggestedKeepId: string;
}
