/**
 * Site estimate (site_measurements). calculateMeasurementTotals is a port of
 * PaintPro-Web storage.ts with the same rounding, so totals match the web.
 */
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { MeasurementCategory, MeasurementItem } from '@shared/types';
import type { Database } from '@shared/types/database';
import { light } from '@/theme/tokens';
import { DEFAULT_EXTRAS, amountInWords, businessFooterHtml, businessHeaderHtml, esc, mergeBusiness, paymentDetailsHtml, pdfBaseCss, type Business } from '@/features/business/business';
import type { SiteRow } from './logic';

export type EstimateRow = Database['public']['Tables']['site_measurements']['Row'];

export type Estimate = {
  categories: MeasurementCategory[];
  total_area_sqft: number;
  gross_amount: number;
  discount_amount: number;
  tax_percent: number;
  tax_amount: number;
  final_estimate_total: number;
};

export function calculateMeasurementTotals(e: { categories?: MeasurementCategory[]; discount_amount?: number; tax_percent?: number }): Estimate {
  const categories = (e.categories ?? []).map((cat): MeasurementCategory => {
    const summary = cat.mode === 'summary';
    const items: MeasurementItem[] = (cat.items ?? []).map((it) => {
      const len = Number(it.length_ft) || 0;
      const ht = Number(it.height_ft) || 0;
      const qty = Number(it.quantity) || 1;
      const sides = Number(it.sides_multiplier) || 1;
      const ded = Number(it.deduction_sqft) || 0;
      const net = Math.max(0, Math.round((len * ht * qty * sides - ded) * 100) / 100);
      return { ...it, length_ft: len, height_ft: ht, quantity: qty, sides_multiplier: sides, deduction_sqft: ded, net_sqft: net };
    });
    const totalSqft = summary
      ? Math.round((Number(cat.summary_area_sqft) || 0) * (Number(cat.multiplier_factor) || 1) * 100) / 100
      : Math.round(items.reduce((s, it) => s + (it.net_sqft || 0), 0) * 100) / 100;
    const rate = Number(cat.rate_per_sqft) || 0;
    return { ...cat, mode: summary ? 'summary' : 'detailed', items, rate_per_sqft: rate, total_sqft: totalSqft, subtotal_amount: Math.round(totalSqft * rate) };
  });
  const total_area_sqft = Math.round(categories.reduce((s, c) => s + (c.total_sqft || 0), 0) * 100) / 100;
  const gross_amount = categories.reduce((s, c) => s + (c.subtotal_amount || 0), 0);
  const discount_amount = Number(e.discount_amount) || 0;
  const taxable = Math.max(0, gross_amount - discount_amount);
  const tax_percent = Number(e.tax_percent) || 0;
  const tax_amount = Math.round((taxable * tax_percent) / 100);
  return { categories, total_area_sqft, gross_amount, discount_amount, tax_percent, tax_amount, final_estimate_total: taxable + tax_amount };
}

export const parseCategories = (row: EstimateRow | null | undefined): MeasurementCategory[] =>
  Array.isArray(row?.categories) ? (row!.categories as unknown as MeasurementCategory[]) : [];

export const unitLabel = (c: MeasurementCategory) => ({ sqft: 'sq ft', rft: 'rft', nos: 'nos', lumpsum: 'lump sum' })[c.rate_unit ?? 'sqft'];

export function newCategory(name: string, id: string): MeasurementCategory {
  return { id, name, rate_per_sqft: 0, rate_unit: 'sqft', mode: 'summary', specification: '', summary_area_sqft: 0, multiplier_factor: 1, items: [], total_sqft: 0, subtotal_amount: 0 };
}

const n = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Who the quote is for: a site row, or a client typed into a standalone estimate. */
export type QuoteFor = Pick<SiteRow, 'client_name' | 'site_name'> & { address?: string | null; phone?: string | null };

/**
 * Quotation PDF in the usual Indian format: business header (name, mobile, email, GSTIN, PAN),
 * quote no., date and validity, client, itemised work with SAC, totals with CGST/SGST,
 * amount in words, bank/UPI details, terms, and a signature block.
 */
export function quotationHtml(site: QuoteFor, e: Estimate, bizIn: Partial<Business> & { name: string }, quoteNo: string, date = new Date()) {
  const biz: Business = { ...mergeBusiness(null, null, {}, '', bizIn.name), ...bizIn, bank: { ...DEFAULT_EXTRAS.bank, ...(bizIn.bank ?? {}) } };
  const fmtDate = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const valid = new Date(date.getTime() + biz.validityDays * 86400000);
  const items = e.categories.filter((c) => c.total_sqft > 0 || c.subtotal_amount > 0);
  const rows = items.map((c, i) => `
    <tr><td class="r" style="width:24px">${i + 1}</td><td><b>${esc(c.name)}</b>${c.specification ? `<div class="sub">${esc(c.specification)}</div>` : ''}</td>
    <td>${esc(biz.sac)}</td><td class="r">${esc(n(c.total_sqft))} ${esc(unitLabel(c))}</td><td class="r">${esc(formatINR(c.rate_per_sqft))}</td><td class="r">${esc(formatINR(c.subtotal_amount))}</td></tr>`).join('');
  const taxable = Math.max(0, e.gross_amount - e.discount_amount);
  const half = e.tax_amount / 2;
  const terms = biz.terms.split('\n').map((t) => t.trim()).filter(Boolean);
  const line = (k: string, v: string, cls = '') => `<tr class="${cls}"><td>${esc(k)}</td><td class="r">${esc(v)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Quotation ${esc(quoteNo)}</title><style>${pdfBaseCss}
  .two { display: flex; gap: 18px; } .two > div { flex: 1; }
  .box { border: 1px solid ${light.line}; border-radius: 8px; padding: 10px 12px; }
  .words { margin-top: 6px; font-size: 10pt; color: ${light.ink2}; }
  ol { margin: 4px 0 0 18px; padding: 0; color: ${light.ink2}; font-size: 9.5pt; line-height: 1.5; }
  .sign { margin-top: 28px; text-align: right; } .sign .line { margin-top: 42px; border-top: 1px solid ${light.ink3}; display: inline-block; min-width: 200px; padding-top: 4px; font-size: 9.5pt; color: ${light.ink2}; }
  </style></head><body>
  ${businessHeaderHtml(biz, { title: 'Quotation', lines: [['Quote no.', quoteNo], ['Date', fmtDate(date)], ['Valid till', fmtDate(valid)]] })}
  <div class="two" style="margin-top:14px">
    <div class="box"><div class="sub">QUOTATION FOR</div><div style="font-weight:700;font-size:12pt;margin-top:2px">${esc(site.client_name)}</div>
      <div class="sub" style="margin-top:2px">${[site.site_name, site.address, site.phone && `Ph ${site.phone}`].filter(Boolean).map(esc).join('<br>')}</div></div>
    <div class="box"><div class="sub">PREPARED BY</div><div style="font-weight:700;font-size:12pt;margin-top:2px">${esc(biz.owner || biz.name)}</div>
      <div class="sub" style="margin-top:2px">${[biz.phone && `Ph ${biz.phone}`, biz.email].filter(Boolean).map(esc).join('<br>')}</div></div>
  </div>
  <h2>Work and rates</h2>
  <table><tr><th class="r">#</th><th>Description of work</th><th>SAC</th><th class="r">Area / Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>${rows}</table>
  <div class="two" style="margin-top:12px">
    <div>
      <div class="sub">Total area: <b>${esc(n(e.total_area_sqft))} sq ft</b></div>
      <div class="words"><b>Amount in words:</b> ${esc(amountInWords(e.final_estimate_total))}</div>
    </div>
    <div><table>
      ${line('Sub total', formatINR(e.gross_amount))}
      ${e.discount_amount ? line('Discount', `− ${formatINR(e.discount_amount)}`) : ''}
      ${e.tax_percent ? line('Taxable value', formatINR(taxable)) : ''}
      ${e.tax_percent ? line(`CGST ${n(e.tax_percent / 2)}%`, formatINR(Math.floor(half))) + line(`SGST ${n(e.tax_percent / 2)}%`, formatINR(Math.ceil(half))) : ''}
      ${line('Grand total', formatINR(e.final_estimate_total), 'tot')}
    </table></div>
  </div>
  ${paymentDetailsHtml(biz)}
  ${terms.length ? `<h2>Terms and conditions</h2><ol>${terms.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
  <div class="sign"><div class="sub">For <b>${esc(biz.name)}</b></div><div class="line">Authorised signatory</div></div>
  ${businessFooterHtml(biz)}
  </body></html>`;
}
