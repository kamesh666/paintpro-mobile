import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { WorkerWeeklyStatement } from '@shared/types/payroll';
import type { BankRow } from '@/data/repositories/peopleRepos';
import { light } from '@/theme/tokens';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Rows for the bank transfer sheet: what is still to pay this week, with bank / UPI details. */
export function bankSheetRows(statements: WorkerWeeklyStatement[], banks: BankRow[]) {
  const byLabour = new Map(banks.map((b) => [b.labour_id, b]));
  return statements
    .map((s) => ({ s, due: Math.max(0, s.totalPayableAmount - s.amountPaid), bank: byLabour.get(s.labour.id) ?? null }))
    .filter((r) => r.due > 0)
    .sort((a, b) => a.s.labour.name.localeCompare(b.s.labour.name));
}

/** Printable sheet (like the web's PrintableBankPayrollSheet). Full account numbers: it is for doing the transfers. */
export function bankSheetHtml(rows: ReturnType<typeof bankSheetRows>, ctx: { business: string; weekLabel: string }) {
  const total = rows.reduce((s, r) => s + r.due, 0);
  const missing = rows.filter((r) => !r.bank?.account_number && !r.bank?.upi_id).length;
  const tr = rows.map((r, i) => `<tr>
    <td class="r">${i + 1}</td><td><b>${esc(r.s.labour.name)}</b><div class="sub">${esc(r.bank?.account_holder ?? '')}</div></td>
    <td>${esc(r.bank?.bank_name ?? '')}${r.bank?.branch ? `<div class="sub">${esc(r.bank.branch)}</div>` : ''}</td>
    <td class="mono">${esc(r.bank?.account_number ?? '—')}</td><td class="mono">${esc(r.bank?.ifsc ?? '—')}</td>
    <td class="mono">${esc(r.bank?.upi_id ?? '—')}</td><td class="r"><b>${esc(formatINR(r.due))}</b></td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Bank transfer sheet</title><style>
  @page { size: A4 landscape; margin: 12mm; } body { font-family: Archivo, 'Helvetica Neue', Arial, sans-serif; color: ${light.ink}; font-size: 11pt; }
  h1 { font-size: 16pt; margin: 0; } .sub { color: ${light.ink3}; font-size: 9.5pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; } td, th { padding: 6px 5px; border-bottom: 1px solid ${light.line}; text-align: left; vertical-align: top; }
  th { font-size: 9.5pt; color: ${light.ink3}; } .r { text-align: right; } .mono { font-family: Menlo, Consolas, monospace; font-size: 10pt; }
  .tot td { font-weight: 700; font-size: 12pt; border-top: 2px solid ${light.ink}; border-bottom: 0; }
  </style></head><body>
  <h1>${esc(ctx.business)} · Bank transfer sheet</h1><div class="sub">Week ${esc(ctx.weekLabel)} · ${rows.length} painters${missing ? ` · ${missing} without bank or UPI details` : ''}</div>
  <table><tr><th class="r">#</th><th>Painter</th><th>Bank</th><th>Account</th><th>IFSC</th><th>UPI</th><th class="r">Amount</th></tr>${tr}
  <tr class="tot"><td colspan="6">Total</td><td class="r">${esc(formatINR(total))}</td></tr></table>
  <p class="sub" style="margin-top:16px">Confidential: contains bank details. Record each payment in PaintPro after transferring.</p>
  </body></html>`;
}
