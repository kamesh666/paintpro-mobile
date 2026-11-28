import { WorkerWeeklyStatement, WeeklyPayrollOverviewSummary } from '../types/payroll';

// Copied from PaintPro-Web src/utils/payrollExport.ts (download/clipboard helpers left out).
// LabourBankDetails / hasPayoutDetails are inlined from labourBankService.ts, which talks to storage.
export interface LabourBankDetails {
  labour_id: string;
  account_holder: string;
  account_number: string;
  ifsc: string;
  bank_name?: string;
  branch?: string;
  upi_id?: string;
  updated_at: string;
}

const isValidIfsc = (v: string) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v);
const isValidAccount = (v: string) => /^\d{9,18}$/.test(v);
const isValidUpi = (v: string) => /^[\w.\-]{2,}@[a-zA-Z][a-zA-Z0-9.\-]{1,}$/.test(v.trim());
/** True when a bank transfer (account + IFSC) or UPI payout can be made. */
export const hasPayoutDetails = (d?: LabourBankDetails | null) =>
  !!d && ((isValidAccount(d.account_number) && isValidIfsc(d.ifsc)) || (!!d.upi_id && isValidUpi(d.upi_id)));

export type CsvExportFormat = 'bank_bulk_payout' | 'detailed_reconciliation' | 'simple_payout';
export type CsvFilterScope = 'all' | 'pending_only' | 'paid_only';

export interface BankCsvExportOptions {
  format?: CsvExportFormat;
  filterScope?: CsvFilterScope;
  companyName?: string;
  orgCode?: string;
  weekLabel?: string;
  weekStartDate?: string;
  weekEndDate?: string;
  includeSummaryFooter?: boolean;
  /** Painter payout details by labour id (account, IFSC, UPI). */
  bankDetails?: Record<string, LabourBankDetails>;
}

/**
 * Escapes a single cell value for CSV output in accordance with RFC 4180.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }
  const str = String(value);
  // If string contains quotes, commas, newlines, or carriage returns, wrap in quotes and escape internal quotes
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

/**
 * Filters statements based on the chosen filter scope
 */
export function filterStatementsForExport(
  statements: WorkerWeeklyStatement[],
  filterScope: CsvFilterScope = 'all'
): WorkerWeeklyStatement[] {
  switch (filterScope) {
    case 'pending_only':
      return statements.filter(s => !s.isFullySettled || (s.totalPayableAmount - s.amountPaid) > 0);
    case 'paid_only':
      return statements.filter(s => s.isFullySettled || s.amountPaid > 0);
    case 'all':
    default:
      return statements;
  }
}

/**
 * Generates CSV content tailored for bank upload, accounting, and payroll reconciliation.
 */
export function generatePayrollCSV(
  statements: WorkerWeeklyStatement[],
  options: BankCsvExportOptions = {}
): string {
  const {
    format = 'bank_bulk_payout',
    filterScope = 'all',
    companyName = 'PaintPro Contracting',
    orgCode = '',
    weekLabel = '',
    weekStartDate = '',
    weekEndDate = '',
    includeSummaryFooter = true,
    bankDetails = {},
  } = options;

  const targetStatements = filterStatementsForExport(statements, filterScope);
  const rows: string[][] = [];

  if (format === 'bank_bulk_payout') {
    // ----------------------------------------------------
    // FORMAT 1: BANK BULK PAYOUT / NEFT / RTGS / UPI FORMAT
    // ----------------------------------------------------
    const headers = [
      'Sl No',
      'Beneficiary Name',
      'Beneficiary Account No',
      'IFSC Code',
      'Bank Name',
      'UPI ID',
      'Bank Details Status',
      'Worker ID',
      'Phone / Contact',
      'Trade / Role',
      'Payout Amount (INR)',
      'Gross Wages (INR)',
      'Advance Deducted (INR)',
      'Past Arrears (INR)',
      'Net Payable (INR)',
      'Amount Paid (INR)',
      'Balance Pending (INR)',
      'Payment Status',
      'Payment Mode',
      'Disbursement Date',
      'Narration / Transfer Remarks',
      'Bank Ref / UTR No'
    ];
    rows.push(headers);

    let totalPayout = 0;
    let totalGross = 0;
    let totalAdvances = 0;
    let totalArrears = 0;
    let totalNet = 0;
    let totalPaid = 0;
    let totalPending = 0;

    targetStatements.forEach((stmt, idx) => {
      const remainingPending = Math.max(0, stmt.totalPayableAmount - stmt.amountPaid);
      // For bank payout file, payout amount is the pending payable or net payable
      const payoutAmount = stmt.isFullySettled ? stmt.amountPaid : (remainingPending > 0 ? remainingPending : stmt.totalPayableAmount);

      totalPayout += payoutAmount;
      totalGross += stmt.grossSalary;
      totalAdvances += stmt.totalAdvancesToDeduct;
      totalArrears += stmt.previousPendingBalance;
      totalNet += stmt.totalPayableAmount;
      totalPaid += stmt.amountPaid;
      totalPending += remainingPending;

      const narration = `Wages ${weekStartDate || ''} to ${weekEndDate || ''} - ${stmt.labour.name}`;

      const bank = bankDetails[stmt.labour.id];
      rows.push([
        String(idx + 1),
        bank?.account_holder || stmt.labour.name || 'Unknown',
        bank?.account_number || '',
        bank?.ifsc || '',
        bank?.bank_name || '',
        bank?.upi_id || '',
        hasPayoutDetails(bank) ? 'OK' : 'MISSING - add in Labours',
        stmt.labour.id ? stmt.labour.id.slice(0, 8).toUpperCase() : `LAB-${idx + 1}`,
        stmt.labour.phone_number || '',
        stmt.labour.role || 'Painter',
        payoutAmount.toFixed(2),
        stmt.grossSalary.toFixed(2),
        stmt.totalAdvancesToDeduct.toFixed(2),
        stmt.previousPendingBalance.toFixed(2),
        stmt.totalPayableAmount.toFixed(2),
        stmt.amountPaid.toFixed(2),
        remainingPending.toFixed(2),
        stmt.paymentStatus || (stmt.isFullySettled ? 'Paid' : 'Pending'),
        stmt.paymentMode || (stmt.isFullySettled ? 'Bank Transfer' : 'Pending Direct Transfer'),
        stmt.paidDate || (stmt.isFullySettled ? (stmt.existingPayment?.paid_date || '') : ''),
        narration,
        stmt.existingPayment?.notes || ''
      ]);
    });

    if (includeSummaryFooter && targetStatements.length > 0) {
      rows.push([
        'TOTALS',
        `Total Workers: ${targetStatements.length}`,
        '', // account
        '', // IFSC
        '', // bank
        '', // UPI
        `${targetStatements.filter(st => !hasPayoutDetails(bankDetails[st.labour.id])).length} missing`,
        '',
        '',
        '',
        totalPayout.toFixed(2),
        totalGross.toFixed(2),
        totalAdvances.toFixed(2),
        totalArrears.toFixed(2),
        totalNet.toFixed(2),
        totalPaid.toFixed(2),
        totalPending.toFixed(2),
        '',
        '',
        '',
        `Cycle: ${weekLabel || `${weekStartDate} - ${weekEndDate}`}`,
        `Org: ${companyName}`
      ]);
    }

  } else if (format === 'detailed_reconciliation') {
    // ----------------------------------------------------
    // FORMAT 2: COMPREHENSIVE RECONCILIATION REGISTER
    // ----------------------------------------------------
    const headers = [
      'Sl No',
      'Worker Code',
      'Worker Full Name',
      'Mobile Phone',
      'Trade Role',
      'Daily Wage Rate (INR)',
      'Shifts Worked',
      'Days Worked',
      'Gross Wages (INR)',
      'Advances Reconciled (INR)',
      'Previous Arrears (INR)',
      'Net Amount Payable (INR)',
      'Actual Amount Disbursed (INR)',
      'Remaining Balance Due (INR)',
      'Settlement Status',
      'Disbursement Mode',
      'Payment Date',
      'Week Start Date',
      'Week End Date',
      'Payroll Cycle Label',
      'Contractor Organization',
      'Supervisor Notes'
    ];
    rows.push(headers);

    let sumShifts = 0;
    let sumGross = 0;
    let sumAdv = 0;
    let sumArrears = 0;
    let sumNet = 0;
    let sumPaid = 0;
    let sumPending = 0;

    targetStatements.forEach((stmt, idx) => {
      const remainingPending = Math.max(0, stmt.totalPayableAmount - stmt.amountPaid);
      sumShifts += stmt.totalShiftsWorked;
      sumGross += stmt.grossSalary;
      sumAdv += stmt.totalAdvancesToDeduct;
      sumArrears += stmt.previousPendingBalance;
      sumNet += stmt.totalPayableAmount;
      sumPaid += stmt.amountPaid;
      sumPending += remainingPending;

      rows.push([
        String(idx + 1),
        stmt.labour.id ? stmt.labour.id.slice(0, 8).toUpperCase() : `LAB-${idx + 1}`,
        stmt.labour.name || '',
        stmt.labour.phone_number || '',
        stmt.labour.role || 'Painter',
        (stmt.labour.daily_wage || 0).toFixed(2),
        stmt.totalShiftsWorked.toFixed(1),
        String(stmt.totalDaysWorked || 0),
        stmt.grossSalary.toFixed(2),
        stmt.totalAdvancesToDeduct.toFixed(2),
        stmt.previousPendingBalance.toFixed(2),
        stmt.totalPayableAmount.toFixed(2),
        stmt.amountPaid.toFixed(2),
        remainingPending.toFixed(2),
        stmt.paymentStatus || (stmt.isFullySettled ? 'Paid' : 'Pending'),
        stmt.paymentMode || '',
        stmt.paidDate || (stmt.existingPayment?.paid_date || ''),
        stmt.weekStartDate || weekStartDate,
        stmt.weekEndDate || weekEndDate,
        weekLabel || `${weekStartDate} to ${weekEndDate}`,
        companyName,
        stmt.notes || stmt.existingPayment?.notes || ''
      ]);
    });

    if (includeSummaryFooter && targetStatements.length > 0) {
      rows.push([
        'TOTALS',
        `Count: ${targetStatements.length}`,
        '',
        '',
        '',
        '',
        sumShifts.toFixed(1),
        '',
        sumGross.toFixed(2),
        sumAdv.toFixed(2),
        sumArrears.toFixed(2),
        sumNet.toFixed(2),
        sumPaid.toFixed(2),
        sumPending.toFixed(2),
        '',
        '',
        '',
        '',
        '',
        weekLabel,
        companyName,
        'Auto-generated by PaintPro OS'
      ]);
    }

  } else {
    // ----------------------------------------------------
    // FORMAT 3: SIMPLE PAYOUT LIST
    // ----------------------------------------------------
    const headers = [
      'Beneficiary Name',
      'Phone Number',
      'Net Payable (INR)',
      'Payment Status',
      'Payment Mode',
      'Remarks'
    ];
    rows.push(headers);

    let sumNet = 0;
    targetStatements.forEach((stmt) => {
      const remainingPending = Math.max(0, stmt.totalPayableAmount - stmt.amountPaid);
      const payableNow = stmt.isFullySettled ? stmt.amountPaid : (remainingPending > 0 ? remainingPending : stmt.totalPayableAmount);
      sumNet += payableNow;

      rows.push([
        stmt.labour.name,
        stmt.labour.phone_number || '',
        payableNow.toFixed(2),
        stmt.paymentStatus || (stmt.isFullySettled ? 'Paid' : 'Pending'),
        stmt.paymentMode || 'Bank Transfer',
        `Weekly Payroll ${weekLabel || weekStartDate} (${stmt.labour.role})`
      ]);
    });

    if (includeSummaryFooter && targetStatements.length > 0) {
      rows.push([
        'TOTAL PAYABLE',
        `Workers: ${targetStatements.length}`,
        sumNet.toFixed(2),
        '',
        '',
        `Cycle: ${weekLabel}`
      ]);
    }
  }

  // Convert array of rows to CSV string
  const csvLines = rows.map(row => row.map(escapeCsvCell).join(','));
  
  // Prepend UTF-8 BOM (\uFEFF) for seamless Microsoft Excel compatibility with special characters
  return '\uFEFF' + csvLines.join('\r\n');
}
