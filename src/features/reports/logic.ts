import { asBusiness, type BusinessInput } from '@/features/business/business';
import type { Attendance, Labour, SalaryAdvance, WeeklyPayment, Site, SiteMaterialItem, SiteExpense } from '@shared/types';
import { computeWeeklyPayrollOverview, paymentAmountPaid } from '@shared/lib/calculators/payroll-calculator';
import { getFiscalMonthsForYear } from '@shared/utils/fiscalYear';
import { calculateAllSitesMaterialAlerts } from '@shared/utils/materialAlertUtils';
import { toWeb, type AdvanceRow, type PaymentRow } from '@/features/today/summary';
import { siteMoney, type ClientPaymentRow, type ExpenseRow, type MaterialRow, type SiteRow } from '@/features/sites/logic';
import type { Database } from '@shared/types/database';

type AttendanceRow = Database['public']['Tables']['attendance']['Row'];
type LabourRow = Database['public']['Tables']['labours']['Row'];

/** Same shape as the web's reportEngine ReportSpec, so a report reads the same on both. */
export type Cell = string | number | null | undefined;
export type ColumnFormat = 'text' | 'money' | 'number' | 'shifts' | 'date';
export interface ReportTable {
  title?: string; columns: { header: string; format?: ColumnFormat }[]; rows: Cell[][]; totals?: Cell[]; emptyText?: string;
  /** Column the phone preview shows beside each row (default: the last money column). */
  previewColumn?: number;
}
export interface ReportSpec {
  title: string; subtitle?: string; fileName: string;
  summary?: { label: string; value: string; tone?: 'good' | 'bad' }[];
  tables: ReportTable[]; notes?: string[];
}

export interface ReportData {
  labours: LabourRow[]; attendance: AttendanceRow[]; advances: AdvanceRow[]; payments: PaymentRow[];
  sites: SiteRow[]; materials: MaterialRow[]; expenses: ExpenseRow[]; clientPayments: ClientPaymentRow[];
}

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const fyRange = (fy: number) => ({ start: `${fy}-04-01`, end: `${fy + 1}-03-31` });
const inFy = (d: string | null | undefined, fy: number) => !!d && d >= `${fy}-04-01` && d <= `${fy + 1}-03-31`;
const paidOn = (p: PaymentRow) => p.paid_date ?? p.week_end_date;

/** Wages paid and advances given, by fiscal month (Apr → Mar). */
export function wagesByMonth(d: Pick<ReportData, 'payments' | 'advances'>, fy: number) {
  return getFiscalMonthsForYear(fy).map((m) => {
    const wages = d.payments.filter((p) => paidOn(p)?.startsWith(m.key)).reduce((s, p) => s + paymentAmountPaid(toWeb<WeeklyPayment>([p])[0]), 0);
    const advances = d.advances.filter((a) => a.date.startsWith(m.key)).reduce((s, a) => s + a.amount, 0);
    return { key: m.key, label: m.shortName, wages, advances };
  });
}

/** Painter weekly report: the web's weekly statement for every painter, for one week. */
export function painterWeekly(d: ReportData, weekStart: string, weekEnd: string, weekLabel: string): ReportSpec {
  const o = computeWeeklyPayrollOverview(toWeb<Labour>(d.labours), weekStart, weekEnd,
    toWeb<Attendance>(d.attendance), toWeb<SalaryAdvance>(d.advances), toWeb<WeeklyPayment>(d.payments));
  const st = o.statements.filter((s) => s.totalShiftsWorked > 0 || s.amountPaid > 0 || s.totalPayableAmount > 0);
  const sum = (f: (s: (typeof st)[number]) => number) => st.reduce((a, s) => a + f(s), 0);
  return {
    title: 'Painter weekly report', subtitle: weekLabel, fileName: `painter-weekly-${weekStart}`,
    summary: [
      { label: 'Wages earned', value: rs(sum((s) => s.grossSalary)) },
      { label: 'Paid', value: rs(sum((s) => s.amountPaid)), tone: 'good' },
      { label: 'Still to pay', value: rs(sum((s) => s.remainingPendingBalance)), tone: sum((s) => s.remainingPendingBalance) > 0 ? 'bad' : undefined },
    ],
    tables: [{
      columns: [{ header: 'Painter' }, { header: 'Shifts', format: 'shifts' }, { header: 'Earned', format: 'money' }, { header: 'Brought fwd', format: 'money' },
        { header: 'Advances', format: 'money' }, { header: 'Payable', format: 'money' }, { header: 'Paid', format: 'money' }, { header: 'Balance', format: 'money' }],
      rows: st.map((s) => [s.labour.name, s.totalShiftsWorked, s.grossSalary, s.previousPendingBalance, s.totalAdvancesToDeduct, s.totalPayableAmount, s.amountPaid, s.remainingPendingBalance]),
      totals: ['Total', sum((s) => s.totalShiftsWorked), sum((s) => s.grossSalary), sum((s) => s.previousPendingBalance), sum((s) => s.totalAdvancesToDeduct),
        sum((s) => s.totalPayableAmount), sum((s) => s.amountPaid), sum((s) => s.remainingPendingBalance)],
      emptyText: 'Nobody worked or was paid this week.',
    }],
  };
}

/** Painter balances as of this week: + we owe them, − advance still to recover. */
export function painterBalances(d: ReportData, weekStart: string, weekEnd: string): ReportSpec {
  const o = computeWeeklyPayrollOverview(toWeb<Labour>(d.labours.filter((l) => l.is_active && !l.is_deleted)), weekStart, weekEnd,
    toWeb<Attendance>(d.attendance), toWeb<SalaryAdvance>(d.advances), toWeb<WeeklyPayment>(d.payments));
  const rows = o.statements.filter((s) => Math.round(s.closingBalance) !== 0).sort((a, b) => b.closingBalance - a.closingBalance);
  const owe = rows.filter((s) => s.closingBalance > 0).reduce((a, s) => a + s.closingBalance, 0);
  const recover = rows.filter((s) => s.closingBalance < 0).reduce((a, s) => a - s.closingBalance, 0);
  return {
    title: 'Painter balances', subtitle: `As of week ${weekStart} – ${weekEnd}`, fileName: `painter-balances-${weekEnd}`,
    summary: [{ label: 'We owe painters', value: rs(owe), tone: owe > 0 ? 'bad' : undefined }, { label: 'Advances to recover', value: rs(recover) }],
    tables: [{
      columns: [{ header: 'Painter' }, { header: 'Role' }, { header: 'Unsettled advances', format: 'money' }, { header: 'Balance', format: 'money' }, { header: 'Meaning' }],
      rows: rows.map((s) => [s.labour.name, s.labour.role, s.totalAdvancesToDeduct, s.closingBalance, s.closingBalance > 0 ? 'Owed to painter' : 'Advance to recover']),
      emptyText: 'Every painter is settled.',
    }],
  };
}

export function siteProfit(d: ReportData): ReportSpec {
  const rows = d.sites.map((s) => ({ s, m: siteMoney(s, d.attendance, d.materials, d.expenses, d.clientPayments) }));
  const sum = (f: (x: (typeof rows)[number]) => number) => rows.reduce((a, x) => a + f(x), 0);
  const profit = sum((x) => x.m.expectedProfit);
  return {
    title: 'Site profit', subtitle: 'All sites, to date', fileName: 'site-profit',
    summary: [{ label: 'Billing', value: rs(sum((x) => x.m.billing)) }, { label: 'Spent', value: rs(sum((x) => x.m.spent)) },
      { label: 'Profit', value: rs(profit), tone: profit >= 0 ? 'good' : 'bad' }, { label: 'Received', value: rs(sum((x) => x.m.received)) }],
    tables: [{
      columns: [{ header: 'Site' }, { header: 'Status' }, { header: 'Value', format: 'money' }, { header: 'Labour', format: 'money' }, { header: 'Material', format: 'money' },
        { header: 'Petty cash', format: 'money' }, { header: 'Profit', format: 'money' }, { header: 'Received', format: 'money' }],
      rows: rows.sort((a, b) => b.m.expectedProfit - a.m.expectedProfit).map(({ s, m }) => [s.site_name, s.status, m.billing, m.labour, m.contractorMaterial, m.pettyCash, m.expectedProfit, m.received]),
      totals: ['Total', '', sum((x) => x.m.billing), sum((x) => x.m.labour), sum((x) => x.m.contractorMaterial), sum((x) => x.m.pettyCash), profit, sum((x) => x.m.received)],
      emptyText: 'No sites yet.',
      previewColumn: 6,
    }],
  };
}

export function materialOverrun(d: ReportData): ReportSpec {
  const r = calculateAllSitesMaterialAlerts(toWeb<Site>(d.sites), toWeb<SiteMaterialItem>(d.materials), toWeb<Attendance>(d.attendance), toWeb<SiteExpense>(d.expenses));
  const rows = r.alerts.filter((a) => a.estimatedMaterialBudget > 0 || a.actualContractorMaterialCost > 0).sort((a, b) => b.overrunPercentage - a.overrunPercentage);
  return {
    title: 'Material overrun', subtitle: 'Material spend against each site\'s material budget', fileName: 'material-overrun',
    summary: [{ label: 'Over by 10%+', value: String(r.alertedSitesCount), tone: r.alertedSitesCount ? 'bad' : undefined },
      { label: 'Slightly over', value: String(r.warningSitesCount) }, { label: 'Within budget', value: String(r.healthySitesCount), tone: 'good' }],
    tables: [{
      columns: [{ header: 'Site' }, { header: 'Budget', format: 'money' }, { header: 'Spent', format: 'money' }, { header: 'Over by', format: 'money' }, { header: 'Over %', format: 'number' }, { header: 'Status' }],
      rows: rows.map((a) => [a.siteName, a.estimatedMaterialBudget, a.actualContractorMaterialCost, a.materialOverrunAmount,
        Math.round(a.overrunPercentage * 10) / 10, a.alertSeverity === 'critical' ? 'Over 10%' : a.alertSeverity === 'warning' ? 'Slightly over' : 'OK']),
      emptyText: 'No material budgets set.',
    }],
    notes: ['Material budget is the estimate saved on the site. Client-supplied and reimbursed material is left out of "Spent".'],
  };
}

export function paymentModes(d: ReportData, fy: number): ReportSpec {
  const modes = new Map<string, { wages: number; advances: number; count: number }>();
  const add = (mode: string | null, k: 'wages' | 'advances', n: number) => {
    const cur = modes.get(mode || 'Not recorded') ?? { wages: 0, advances: 0, count: 0 };
    cur[k] += n; cur.count += 1; modes.set(mode || 'Not recorded', cur);
  };
  d.payments.filter((p) => inFy(paidOn(p), fy)).forEach((p) => { const n = paymentAmountPaid(toWeb<WeeklyPayment>([p])[0]); if (n > 0) add(p.payment_mode, 'wages', n); });
  d.advances.filter((a) => inFy(a.date, fy)).forEach((a) => add(a.payment_mode, 'advances', a.amount));
  const rows = [...modes.entries()].sort((a, b) => b[1].wages + b[1].advances - (a[1].wages + a[1].advances));
  const total = rows.reduce((a, [, v]) => a + v.wages + v.advances, 0);
  return {
    title: 'Payment modes', subtitle: `FY ${fy}-${String(fy + 1).slice(2)}`, fileName: `payment-modes-fy${fy}`,
    summary: [{ label: 'Total paid out', value: rs(total) }],
    tables: [{
      columns: [{ header: 'Mode' }, { header: 'Wages', format: 'money' }, { header: 'Advances', format: 'money' }, { header: 'Total', format: 'money' }, { header: 'Share %', format: 'number' }, { header: 'Payments', format: 'number' }],
      rows: rows.map(([m, v]) => [m, v.wages, v.advances, v.wages + v.advances, total ? Math.round(((v.wages + v.advances) / total) * 1000) / 10 : 0, v.count]),
      emptyText: 'Nothing paid in this year.',
    }],
  };
}

export function casualWork(d: ReportData, fy: number): ReportSpec {
  const names = new Map(d.labours.map((l) => [l.id, l.name]));
  const siteNames = new Map(d.sites.map((s) => [s.id, s.site_name]));
  const rows = d.attendance.filter((a) => a.is_casual_work && inFy(a.date, fy)).sort((a, b) => b.date.localeCompare(a.date));
  const wages = rows.reduce((s, a) => s + (a.wage_for_day ?? 0), 0);
  return {
    title: 'Casual work', subtitle: `FY ${fy}-${String(fy + 1).slice(2)}`, fileName: `casual-work-fy${fy}`,
    summary: [{ label: 'Days', value: String(rows.length) }, { label: 'Wages', value: rs(wages) }],
    tables: [{
      columns: [{ header: 'Date', format: 'date' }, { header: 'Painter' }, { header: 'Site' }, { header: 'Shift', format: 'shifts' }, { header: 'Wage', format: 'money' }, { header: 'Note' }],
      rows: rows.map((a) => [a.date, names.get(a.labour_id) ?? 'Removed painter', a.site_id ? siteNames.get(a.site_id) ?? '' : '', a.shift_count, a.wage_for_day ?? 0, a.notes ?? '']),
      totals: ['Total', '', '', rows.reduce((s, a) => s + a.shift_count, 0), wages, ''],
      emptyText: 'No casual work this year.',
    }],
  };
}

/* ------------------------------------------------------------------ rendering */

function fmt(v: Cell, f?: ColumnFormat): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') {
    if (f === 'money') return `${v < 0 ? '−' : ''}₹${Math.abs(Math.round(v)).toLocaleString('en-IN')}`;
    if (f === 'shifts') return String(Math.round(v * 100) / 100);
    return v.toLocaleString('en-IN');
  }
  if (f === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const [y, m, d] = v.split('-'); return `${d}/${m}/${y}`; }
  return v;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const right = (f?: ColumnFormat) => f === 'money' || f === 'number' || f === 'shifts';

export function reportHtml(spec: ReportSpec, business: BusinessInput): string {
  const biz = asBusiness(business);
  const stamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const tables = spec.tables.map((t) => `
    ${t.title ? `<h3>${esc(t.title)}</h3>` : ''}
    <table><thead><tr>${t.columns.map((c) => `<th class="${right(c.format) ? 'r' : ''}">${esc(c.header)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.length ? t.rows.map((r) => `<tr>${r.map((v, i) => `<td class="${right(t.columns[i]?.format) ? 'r' : ''}">${esc(fmt(v, t.columns[i]?.format))}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${t.columns.length}" class="empty">${esc(t.emptyText ?? 'Nothing to show.')}</td></tr>`}</tbody>
    ${t.totals && t.rows.length ? `<tfoot><tr>${t.totals.map((v, i) => `<td class="${right(t.columns[i]?.format) ? 'r' : ''}">${esc(fmt(v, t.columns[i]?.format))}</td>`).join('')}</tr></tfoot>` : ''}
    </table>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#111827;margin:28px;font-size:11px}
    header{display:flex;justify-content:space-between;border-bottom:2px solid #2F5F98;padding-bottom:8px;margin-bottom:14px}
    h1{font-size:18px;margin:0}h2{font-size:12px;color:#4B5563;font-weight:500;margin:2px 0 0}h3{font-size:12px;margin:16px 0 6px}
    .biz{text-align:right;color:#4B5563}.biz b{color:#111827;font-size:12px}
    .sum{display:flex;gap:8px;margin-bottom:12px}.sum div{flex:1;border:1px solid #DDE2E9;border-radius:6px;padding:6px 8px}
    .sum span{display:block;color:#6B7280;font-size:10px}.sum b{font-size:13px}.good{color:#188038}.bad{color:#BA1A1A}
    table{width:100%;border-collapse:collapse}th{background:#EEF2F8;text-align:left;padding:5px;font-size:10px}
    td{padding:5px;border-bottom:1px solid #EEF0F3}tbody tr:nth-child(even){background:#F9FAFC}.r{text-align:right}
    tfoot td{font-weight:700;border-top:1.5px solid #111827}.empty{text-align:center;color:#6B7280;padding:16px}
    .notes{color:#6B7280;margin-top:12px}footer{margin-top:18px;color:#9CA3AF;font-size:9px}
  </style></head><body>
    <header><div><h1>${esc(spec.title)}</h1>${spec.subtitle ? `<h2>${esc(spec.subtitle)}</h2>` : ''}</div><div class="biz"><b>${esc(biz.name)}</b>${[biz.phone, biz.email].filter(Boolean).length ? `<br/>${[biz.phone, biz.email].filter(Boolean).map(esc).join(' · ')}` : ''}${biz.gstin ? `<br/>GSTIN ${esc(biz.gstin)}` : ''}<br/>Generated ${esc(stamp)}</div></header>
    ${spec.summary?.length ? `<div class="sum">${spec.summary.map((s) => `<div><span>${esc(s.label)}</span><b class="${s.tone ?? ''}">${esc(s.value)}</b></div>`).join('')}</div>` : ''}
    ${tables}
    ${spec.notes?.length ? `<div class="notes">${spec.notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
    <footer>PaintPro</footer></body></html>`;
}

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function reportCsv(spec: ReportSpec): string {
  const lines: string[] = [csvCell(spec.title), ...(spec.subtitle ? [csvCell(spec.subtitle)] : []), ''];
  for (const t of spec.tables) {
    if (t.title) lines.push(csvCell(t.title));
    lines.push(t.columns.map((c) => csvCell(c.header)).join(','));
    // Numbers stay raw so they add up in Excel.
    for (const r of t.rows) lines.push(r.map((v, i) => csvCell(typeof v === 'number' ? String(Math.round(v * 100) / 100) : fmt(v, t.columns[i]?.format))).join(','));
    if (t.totals) lines.push(t.totals.map((v) => csvCell(typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v ?? ''))).join(','));
    lines.push('');
  }
  return '﻿' + lines.join('\n');
}

export const REPORTS = [
  { id: 'painter-weekly', title: 'Painter weekly report', sub: 'Earned, advances, paid and balance per painter' },
  { id: 'balances', title: 'Painter balances', sub: 'Who we owe, and advances still to recover' },
  { id: 'site-profit', title: 'Site profit', sub: 'Value, costs and profit for every site' },
  { id: 'material-overrun', title: 'Material overrun', sub: 'Material spend against budget' },
  { id: 'payment-modes', title: 'Payment modes', sub: 'Cash, PhonePe and GPay for the year' },
  { id: 'casual-work', title: 'Casual work', sub: 'Casual days and wages for the year' },
] as const;
export type ReportId = (typeof REPORTS)[number]['id'];
