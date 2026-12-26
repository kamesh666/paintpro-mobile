import { itemTotals, levelChip, siteMaterialLines } from './logic';
import { BILLING, type MaterialRow, type SiteRow } from '@/features/sites/logic';

const site = (id: string, over: Partial<SiteRow> = {}): SiteRow => ({
  id, site_name: `Site ${id}`, client_name: 'C', address: null, site_type: 'Contract', client_rate_per_shift: null,
  total_budget: 100000, start_date: '2026-11-03', end_date: null, status: 'Ongoing', notes: null, org_id: 'o', user_id: 'u',
  created_at: '', updated_at: '', ...over,
} as SiteRow);
let n = 0;
const mat = (siteId: string, cost: number, over: Partial<MaterialRow> = {}): MaterialRow => ({
  id: `m${++n}`, site_id: siteId, item_name: 'Wall putty', category: 'Putty', brand: 'Birla', quantity: 1, unit: 'Bag', unit_price: cost, total_cost: cost,
  billing_status: BILLING.contractor, is_reimbursed: false, dispatch_date: '2026-12-01', created_at: '', org_id: 'o', user_id: 'u',
  application_area: null, color_code: null, color_type: 'White/Base', formula_base: null, invoice_bill_number: null, notes: null,
  reimbursement_date: null, reimbursement_ref: null, shade_name: null, vendor_store_name: null, ...over,
} as MaterialRow);

describe('cross-site materials', () => {
  it('compares each site with its material budget, worst first', () => {
    // Contract of ₹1,00,000 → ₹35,000 material budget.
    const sites = [site('a'), site('b'), site('c'), site('d', { site_type: 'Daily' as SiteRow['site_type'], total_budget: 0 }), site('e')];
    const mats = [
      mat('a', 20000), mat('b', 40000), mat('c', 36000), mat('d', 5000),
      mat('a', 3000, { billing_status: BILLING.reimbursed }), // client pays back: not "spent", but to claim
    ];
    const lines = siteMaterialLines(sites, mats, [], []);
    expect(lines.map((l) => [l.site.id, l.level])).toEqual([['b', 'over'], ['c', 'slight'], ['a', 'ok'], ['e', 'ok'], ['d', 'none']]);
    const a = lines.find((l) => l.site.id === 'a')!;
    expect(a).toMatchObject({ budget: 35000, spent: 20000, gross: 23000, toClaim: 3000, toClaimCount: 1, bills: 2 });
    expect(lines[0].over).toBe(5000);
    expect(levelChip('over', 114.3)).toEqual({ label: '14% over', tone: 'bad' });
    expect(levelChip('none', null).label).toBe('No budget');
  });

  it('adds up the same item across sites by name and unit', () => {
    const t = itemTotals([
      mat('a', 500, { quantity: 2 }), mat('b', 800, { item_name: ' wall  putty ', quantity: 3, dispatch_date: '2026-12-09' }),
      mat('a', 1200, { item_name: 'Primer', unit: 'L', quantity: 10 }), mat('a', 100, { quantity: 1, unit: 'Kg' }),
    ]);
    expect(t.map((x) => [x.name, x.unit, x.qty, x.cost])).toEqual([['Wall putty', 'Bag', 5, 1300], ['Primer', 'L', 10, 1200], ['Wall putty', 'Kg', 1, 100]]);
    expect(t[0]).toMatchObject({ rate: 260, lastDate: '2026-12-09', sites: [{ siteId: 'b', qty: 3, cost: 800 }, { siteId: 'a', qty: 2, cost: 500 }] });
  });

  it('lists the shades an item was bought in', () => {
    const [t] = itemTotals([
      mat('a', 500, { quantity: 2, shade_name: 'Patch of gourds', color_code: 'GG 7113' }), mat('b', 500, { quantity: 3, shade_name: 'patch of gourds', color_code: 'gg7113' }),
      mat('a', 500, { quantity: 1, shade_name: 'Ivory' }), mat('a', 500),
    ]);
    expect(t.shades).toEqual([{ brand: 'Birla', shade_name: 'Patch of gourds', color_code: 'GG 7113', qty: 5 }, { brand: 'Birla', shade_name: 'Ivory', color_code: null, qty: 1 }]);
  });
});
