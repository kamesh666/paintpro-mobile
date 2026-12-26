import type { WorkerWeeklyStatement } from '@shared/types/payroll';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { format } from 'date-fns';
import { light } from '@/theme/tokens';
import { DAY_LABEL, leaveDays, weekDays } from './weekDays';
import { asBusiness, businessFooterHtml, businessHeaderHtml, esc, pdfBaseCss, type BusinessInput } from '@/features/business/business';

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Salary slip as HTML for expo-print, styled with the Monsoon Blue tokens.
 * Same figures as the statement screen (shared payroll calculator).
 */
export function salarySlipHtml(s: WorkerWeeklyStatement, ctx: {
  business: BusinessInput; siteName: (id?: string | null) => string; weekLabel: string;
  /** For which days count as leave yet (default: now). */
  today?: string;
}): string {
  const days = weekDays(s.weekStartDate, s.weekAttendance, ctx.today ?? format(new Date(), 'yyyy-MM-dd'), s.labour.joined_date);
  const leaves = leaveDays(days);
  const rows = days.map((d) => d.status === 'worked' ? d.rows.map((a) => `
    <tr><td>${esc(day(a.date))}</td><td>${esc(a.is_casual_work ? 'Casual work' : ctx.siteName(a.site_id))}</td>
    <td class="r">${esc(a.shift_count)}</td><td class="r">${esc(formatINR(Number(a.wage_for_day)))}</td></tr>`).join('')
    : `<tr><td>${esc(day(d.date))}</td><td class="sub"${d.status === 'leave' ? ' style="color:#B25000;font-weight:600"' : ''}>${esc(DAY_LABEL[d.status])}</td><td class="r sub">—</td><td class="r sub">—</td></tr>`).join('');
  const line = (k: string, v: string, cls = '') => `<tr class="${cls}"><td>${esc(k)}</td><td class="r">${esc(v)}</td></tr>`;
  const left = Math.max(0, s.totalPayableAmount - s.amountPaid);
  const biz = asBusiness(ctx.business);

  return `<!doctype html><html><head><meta charset="utf-8"><title>Salary slip</title><style>${pdfBaseCss}
  .who { margin-top: 14px; display: flex; justify-content: space-between; }
  .foot { margin-top: 28px; color: ${light.ink3}; font-size: 9.5pt; }
  </style></head><body>
  ${businessHeaderHtml(biz, { title: 'Salary slip', lines: [['Week', ctx.weekLabel]] })}
  <div class="who"><div><div style="font-weight:700;font-size:14pt">${esc(s.labour.name)}</div><div class="sub">${esc(s.labour.role)} · ${esc(formatINR(s.labour.daily_wage))} a shift</div></div>
  <div class="sub" style="text-align:right">${esc(s.totalDaysWorked)} ${s.totalDaysWorked === 1 ? 'day' : 'days'} · ${esc(s.totalShiftsWorked)} shifts${leaves ? ` · ${leaves} leave` : ''}</div></div>
  <h2>Days worked</h2>
  <table><tr><th>Day</th><th>Site</th><th class="r">Shifts</th><th class="r">Wage</th></tr>${rows || '<tr><td colspan="4" class="sub">No attendance this week</td></tr>'}</table>
  <h2>Pay</h2>
  <table>
    ${line('Wages this week', formatINR(s.grossSalary))}
    ${s.totalAdvancesToDeduct ? line('Advance taken back', `− ${formatINR(s.totalAdvancesToDeduct)}`) : ''}
    ${s.previousPendingBalance ? line('Left over from earlier weeks', `+ ${formatINR(s.previousPendingBalance)}`) : ''}
    ${s.advanceCarriedIn ? line('Advance carried in', `− ${formatINR(s.advanceCarriedIn)}`) : ''}
    ${line('To pay', formatINR(s.totalPayableAmount), 'tot')}
    ${line(`Paid${s.paidDate ? ` (${day(s.paidDate)}${s.paymentMode ? `, ${s.paymentMode}` : ''})` : ''}`, formatINR(s.amountPaid))}
    ${line('Balance moving to next week', formatINR(left))}
    ${s.laterAdvances.length ? line('Advance to take back in a later week', formatINR(s.laterAdvances.reduce((t, a) => t + Number(a.amount), 0))) : ''}
    ${s.advanceCarriedForward ? line('Advance still to recover', formatINR(s.advanceCarriedForward)) : ''}
  </table>
  <div class="foot">Generated on ${esc(new Date().toLocaleString('en-IN'))}.</div>
  ${businessFooterHtml(biz)}
  </body></html>`;
}
