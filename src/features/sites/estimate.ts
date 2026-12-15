/**
 * Site estimate (site_measurements). calculateMeasurementTotals is a port of
 * PaintPro-Web storage.ts with the same rounding, so totals match the web.
 */
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { MeasurementCategory, MeasurementItem } from '@shared/types';
import type { Database } from '@shared/types/database';
import { light } from '@/theme/tokens';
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

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const n = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Who the quote is for: a site row, or a client typed into a standalone estimate. */
export type QuoteFor = Pick<SiteRow, 'client_name' | 'site_name'> & { address?: string | null; phone?: string | null };

export function quotationHtml(site: QuoteFor, e: Estimate, biz: { name: string; gstin?: string | null; phone?: string | null; address?: string | null; tagline?: string | null }, quoteNo: string) {
  const rows = e.categories.filter((c) => c.total_sqft > 0 || c.subtotal_amount > 0).map((c) => `
    <tr><td><b>${esc(c.name)}</b>${c.specification ? `<div class="sub">${esc(c.specification)}</div>` : ''}</td>
    <td class="r">${esc(n(c.total_sqft))} ${esc(unitLabel(c))}</td><td class="r">${esc(formatINR(c.rate_per_sqft))}</td><td class="r">${esc(formatINR(c.subtotal_amount))}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Quotation</title><style>
  @page { margin: 18mm 14mm; } body { font-family: Archivo, 'Helvetica Neue', Arial, sans-serif; color: ${light.ink}; font-size: 12pt; }
  .hd { display: flex; justify-content: space-between; border-bottom: 2px solid ${light.acc}; padding-bottom: 8px; }
  h1 { font-size: 20pt; margin: 0; } .sub { color: ${light.ink3}; font-size: 10pt; } h2 { font-size: 13pt; margin: 18px 0 6px; color: ${light.ink2}; }
  table { width: 100%; border-collapse: collapse; } td, th { padding: 7px 4px; border-bottom: 1px solid ${light.line}; text-align: left; vertical-align: top; }
  th { font-size: 10pt; color: ${light.ink3}; } .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tot td { font-weight: 700; font-size: 14pt; border-top: 2px solid ${light.ink}; border-bottom: 0; }
  </style></head><body>
  <div class="hd"><div><h1>${esc(biz.name)}</h1><div class="sub">${biz.tagline ? `${esc(biz.tagline)}<br>` : ''}${biz.gstin ? `GSTIN ${esc(biz.gstin)} · ` : ''}${esc(biz.phone ?? '')}<br>${esc(biz.address ?? '')}</div></div>
  <div style="text-align:right"><div style="font-weight:700;font-size:14pt">Quotation</div><div class="sub">${esc(quoteNo)}<br>${esc(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }))}</div></div></div>
  <h2>For</h2><div style="font-weight:700">${esc(site.client_name)}</div><div class="sub">${[site.site_name, site.address, site.phone].filter(Boolean).map(esc).join(' · ')}</div>
  <h2>Work and rates</h2>
  <table><tr><th>Work</th><th class="r">Area</th><th class="r">Rate</th><th class="r">Amount</th></tr>${rows}</table>
  <table style="margin-top:10px">
    <tr><td>Total area</td><td class="r">${esc(n(e.total_area_sqft))} sq ft</td></tr>
    <tr><td>Gross</td><td class="r">${esc(formatINR(e.gross_amount))}</td></tr>
    ${e.discount_amount ? `<tr><td>Discount</td><td class="r">− ${esc(formatINR(e.discount_amount))}</td></tr>` : ''}
    ${e.tax_percent ? `<tr><td>GST ${esc(e.tax_percent)}%</td><td class="r">${esc(formatINR(e.tax_amount))}</td></tr>` : ''}
    <tr class="tot"><td>Quote total</td><td class="r">${esc(formatINR(e.final_estimate_total))}</td></tr>
  </table>
  <p class="sub" style="margin-top:24px">Rates include labour${e.tax_percent ? ' and GST as shown' : ''}. Valid for 30 days.</p>
  </body></html>`;
}
