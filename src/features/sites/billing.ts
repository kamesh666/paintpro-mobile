/**
 * Client billing for a site (contractor only). Labour-based: shifts × client
 * rate per Mon–Sun week, like the web's getSiteWeeklyBilling. Payments from the
 * client are applied to the oldest weeks first to show Paid / Part paid / Due.
 */
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { AttendanceRow } from '@/features/attendance/register';
import type { ClientPaymentRow, SiteRow } from './logic';
import { light } from '@/theme/tokens';

export type BillingWeek = { start: string; end: string; label: string; shifts: number; amount: number; received: number; status: 'Paid' | 'Part paid' | 'Due' | 'This week'; tone: 'ok' | 'warn' | 'mute' | 'acc' };

export function billingWeeks(site: SiteRow, attendance: AttendanceRow[], payments: ClientPaymentRow[], today: string): BillingWeek[] {
  const rate = Number(site.client_rate_per_shift || 0);
  const byWeek = new Map<string, number>();
  for (const a of attendance) {
    if (a.site_id !== site.id || a.is_casual_work) continue;
    const k = format(startOfWeek(parseISO(a.date), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    byWeek.set(k, (byWeek.get(k) ?? 0) + Number(a.shift_count));
  }
  const thisWeek = format(startOfWeek(parseISO(today), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  let pool = payments.filter((p) => p.site_id === site.id).reduce((s, p) => s + Number(p.amount), 0);
  return [...byWeek.keys()].sort().map((start) => {
    const shifts = byWeek.get(start)!;
    const amount = Math.round(shifts * rate * 100) / 100;
    const received = Math.min(pool, amount);
    pool -= received;
    const end = format(addDays(parseISO(start), 6), 'yyyy-MM-dd');
    const [status, tone]: [BillingWeek['status'], BillingWeek['tone']] =
      received >= amount && amount > 0 ? ['Paid', 'ok'] : received > 0 ? ['Part paid', 'warn'] : start === thisWeek ? ['This week', 'mute'] : ['Due', 'warn'];
    return { start, end, label: `${format(parseISO(start), 'd')} – ${format(parseISO(end), 'd MMM')}`, shifts, amount, received, status, tone };
  });
}

export function billingTotals(site: SiteRow, weeks: BillingWeek[], payments: ClientPaymentRow[]) {
  const billed = site.site_type === 'Labour-Based' ? weeks.reduce((s, w) => s + w.amount, 0) : Number(site.total_budget || 0);
  const received = payments.filter((p) => p.site_id === site.id).reduce((s, p) => s + Number(p.amount), 0);
  return { billed, received, due: Math.max(0, billed - received) };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function invoiceHtml(site: SiteRow, weeks: BillingWeek[], payments: ClientPaymentRow[], biz: { name: string; gstin?: string | null; phone?: string | null; address?: string | null }, invoiceNo: string) {
  const t = billingTotals(site, weeks, payments);
  const lines = site.site_type === 'Labour-Based'
    ? weeks.map((w) => `<tr><td>${esc(w.label)}</td><td class="r">${esc(w.shifts)}</td><td class="r">${esc(formatINR(Number(site.client_rate_per_shift || 0)))}</td><td class="r">${esc(formatINR(w.amount))}</td></tr>`).join('')
    : `<tr><td>Painting work as agreed (contract)</td><td class="r">—</td><td class="r">—</td><td class="r">${esc(formatINR(t.billed))}</td></tr>`;
  const pays = payments.filter((p) => p.site_id === site.id).sort((a, b) => a.payment_date.localeCompare(b.payment_date))
    .map((p) => `<tr><td>${esc(format(parseISO(p.payment_date), 'd MMM yyyy'))} · ${esc(p.payment_mode)}${p.transaction_ref ? ` · ${esc(p.transaction_ref)}` : ''}</td><td class="r">${esc(formatINR(Number(p.amount)))}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice</title><style>
  @page { margin: 18mm 14mm; } body { font-family: Archivo, 'Helvetica Neue', Arial, sans-serif; color: ${light.ink}; font-size: 12pt; }
  .hd { display: flex; justify-content: space-between; border-bottom: 2px solid ${light.acc}; padding-bottom: 8px; }
  h1 { font-size: 20pt; margin: 0; } .sub { color: ${light.ink3}; font-size: 10.5pt; } h2 { font-size: 13pt; margin: 18px 0 6px; color: ${light.ink2}; }
  table { width: 100%; border-collapse: collapse; } td, th { padding: 6px 4px; border-bottom: 1px solid ${light.line}; text-align: left; }
  th { font-size: 10pt; color: ${light.ink3}; } .r { text-align: right; font-variant-numeric: tabular-nums; }
  .tot td { font-weight: 700; font-size: 13pt; border-top: 2px solid ${light.ink}; border-bottom: 0; }
  </style></head><body>
  <div class="hd"><div><h1>${esc(biz.name)}</h1><div class="sub">${biz.gstin ? `GSTIN ${esc(biz.gstin)}<br>` : ''}${esc(biz.address ?? '')} ${esc(biz.phone ?? '')}</div></div>
  <div style="text-align:right"><div style="font-weight:700;font-size:14pt">Invoice</div><div class="sub">${esc(invoiceNo)}<br>${esc(format(new Date(), 'd MMM yyyy'))}</div></div></div>
  <h2>Bill to</h2><div style="font-weight:700">${esc(site.client_name)}</div><div class="sub">${esc(site.site_name)}${site.address ? ` · ${esc(site.address)}` : ''}</div>
  <h2>Work</h2><table><tr><th>${site.site_type === 'Labour-Based' ? 'Week' : 'Item'}</th><th class="r">Shifts</th><th class="r">Rate</th><th class="r">Amount</th></tr>${lines}
  <tr class="tot"><td colspan="3">Total</td><td class="r">${esc(formatINR(t.billed))}</td></tr></table>
  ${pays ? `<h2>Received</h2><table>${pays}<tr class="tot"><td>Total received</td><td class="r">${esc(formatINR(t.received))}</td></tr></table>` : ''}
  <h2>Balance due</h2><table><tr class="tot"><td>Due</td><td class="r">${esc(formatINR(t.due))}</td></tr></table>
  </body></html>`;
}
