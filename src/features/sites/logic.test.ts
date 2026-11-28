import { latestFeed, materialStatus, materialSummary, siteMoney, stageView, weeklyShifts, type MaterialRow, type SiteRow, type StageRow } from './logic';

const site = (over: Partial<SiteRow> = {}): SiteRow => ({
  id: 's1', site_name: 'Kumar Residence', client_name: 'Mr. Kumar', address: null, site_type: 'Contract', client_rate_per_shift: null,
  total_budget: 450000, start_date: '2026-11-03', end_date: null, status: 'Ongoing', notes: null, org_id: 'o', user_id: 'u',
  created_at: '', updated_at: '', ...over,
} as SiteRow);
const att = (date: string, shift: number, wage: number, siteId: string | null = 's1', labour = 'l1') => ({
  id: `${labour}${date}${siteId}`, labour_id: labour, date, shift_count: shift, wage_for_day: wage, site_id: siteId, is_casual_work: siteId === null,
  org_id: 'o', user_id: 'u', notes: null, created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
});
const mat = (cost: number, billing: string, reimbursed = false, over: Partial<MaterialRow> = {}): MaterialRow => ({
  id: `m${cost}`, site_id: 's1', item_name: 'Putty', category: 'Putty', brand: 'Asian Paints', quantity: 6, unit: 'Bag', color_type: 'White/Base',
  shade_name: null, color_code: null, formula_base: null, unit_price: cost / 6, total_cost: cost, billing_status: billing, is_reimbursed: reimbursed,
  reimbursement_date: null, reimbursement_ref: null, dispatch_date: '2026-11-26', vendor_store_name: null, invoice_bill_number: null,
  application_area: null, notes: null, org_id: 'o', user_id: 'u', created_at: '2026-11-26T10:00:00Z', ...over,
} as MaterialRow);
const exp = (amount: number, date = '2026-11-26') => ({
  id: `e${amount}`, site_id: 's1', org_id: 'o', user_id: 'u', date, category: 'Tea_Snacks', item_description: 'Tea', amount,
  payment_mode: 'Cash', receipt_photo_url: null, notes: null, created_at: `${date}T09:00:00Z`, updated_at: '',
});

describe('siteMoney (port of web calculateSiteProfitability)', () => {
  const attendance = [att('2026-11-24', 1, 950), att('2026-11-25', 1.5, 1425), att('2026-11-25', 1, 800, null), att('2026-11-25', 1, 800, 's2')];
  const materials = [mat(10000, 'Contractor Expense'), mat(5000, 'Client-Reimbursed Material'), mat(2000, 'Client-Supplied Material')];
  const payments = [{ id: 'p', site_id: 's1', amount: 250000 }, { id: 'q', site_id: 's2', amount: 9 }] as never[];

  it('contract: spent = labour + contractor material + petty cash; profit = budget left', () => {
    const m = siteMoney(site(), attendance, materials, [exp(500)], payments);
    expect(m.labour).toBe(2375);
    expect(m.shifts).toBe(2.5);
    expect(m.spent).toBe(2375 + 10000 + 500);
    expect(m.expectedProfit).toBe(450000 - 12875);
    expect(m.received).toBe(250000);
    expect(m.usedPct).toBe(3);
    expect(m.health).toBe('good');
  });

  it('labour-based: billing = shifts × client rate', () => {
    const m = siteMoney(site({ site_type: 'Labour-Based', client_rate_per_shift: 1200, total_budget: 0 }), attendance, [], [], []);
    expect(m.billing).toBe(3000);
    expect(m.expectedProfit).toBe(3000 - 2375);
    expect(m.usedPct).toBe(0);
  });

  it('over budget is critical', () => {
    expect(siteMoney(site({ total_budget: 1000 }), attendance, [], [], []).health).toBe('critical');
  });
});

describe('materials', () => {
  it('summarises what to claim from the client', () => {
    const s = materialSummary([mat(10000, 'Contractor Expense'), mat(5000, 'Client-Reimbursed Material'), mat(3000, 'Client-Reimbursed Material', true), mat(2000, 'Client-Supplied Material')]);
    expect(s).toEqual({ total: 20000, contractor: 10000, toClaim: 5000, claimed: 3000, supplied: 2000, toClaimCount: 1 });
    expect(materialStatus(mat(1, 'Client-Reimbursed Material'))).toEqual({ label: 'To claim', tone: 'warn' });
  });
});

describe('overview', () => {
  it('weekly shifts for the last weeks, this week last', () => {
    const w = weeklyShifts([att('2026-11-24', 1, 0), att('2026-11-25', 1.5, 0), att('2026-11-17', 2, 0), att('2026-11-24', 1, 0, 's2')], 's1', '2026-11-27', 2);
    expect(w).toEqual([{ from: '2026-11-16', label: '16 Nov', shifts: 2 }, { from: '2026-11-23', label: 'This wk', shifts: 2.5 }]);
  });
  it('latest feed mixes attendance days, materials and expenses, newest first', () => {
    const f = latestFeed('s1', [att('2026-11-27', 1, 0), att('2026-11-27', 1, 0, 's1', 'l2')], [mat(100, 'Contractor Expense')], [exp(50, '2026-11-25')]);
    expect(f.map((i) => i.kind)).toEqual(['attendance', 'material', 'expense']);
    expect(f[0].text).toBe('2 painters · 2 shifts');
  });
  it('stage view flags over pace near the target', () => {
    const st = { status: 'In Progress', target_shifts: 92 } as StageRow;
    expect(stageView(st, 96)).toMatchObject({ label: 'Over pace', tone: 'warn', pct: 100 });
    expect(stageView({ ...st, status: 'Completed' }, 46)).toMatchObject({ label: 'Done', tone: 'ok' });
  });
});
