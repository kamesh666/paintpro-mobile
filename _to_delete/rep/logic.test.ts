import { casualWork, painterBalances, painterWeekly, paymentModes, reportCsv, reportHtml, wagesByMonth, type ReportData } from './logic';

const labour = (id: string, name: string, wage = 800) => ({
  id, name, daily_wage: wage, role: 'Painter', is_active: true, is_deleted: false, phone_number: null, notes: null, joined_date: '2026-01-01',
  org_id: 'o', user_id: 'u', created_at: '', updated_at: '', deleted_at: null,
}) as unknown as ReportData['labours'][number];
const att = (id: string, labour_id: string, date: string, shift = 1, wage = 800, casual = false) => ({
  id, labour_id, date, shift_count: shift, wage_for_day: wage, site_id: 's1', is_casual_work: casual, notes: null, org_id: 'o', user_id: 'u',
  created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
}) as unknown as ReportData['attendance'][number];

const data: ReportData = {
  labours: [labour('l1', 'Ravi'), labour('l2', 'Mani')],
  attendance: [att('a1', 'l1', '2026-11-16'), att('a2', 'l1', '2026-11-17', 0.5, 400), att('a3', 'l2', '2026-11-16', 1, 800, true)],
  advances: [{ id: 'ad1', labour_id: 'l2', amount: 1500, date: '2026-11-10', payment_mode: 'Cash', is_settled: false, reason: null, settled_in_payment_id: null, org_id: 'o', user_id: 'u', created_at: '' } as unknown as ReportData['advances'][number]],
  payments: [{ id: 'p1', labour_id: 'l1', week_start_date: '2026-11-16', week_end_date: '2026-11-22', amount_paid: 1200, net_salary_paid: 1200, paid_date: '2026-11-22',
    payment_mode: 'PhonePe', payment_status: 'Paid', gross_salary: 1200, advances_deducted: 0 } as unknown as ReportData['payments'][number]],
  sites: [], materials: [], expenses: [], clientPayments: [],
};

describe('reports', () => {
  it('sums wages and advances into fiscal months', () => {
    const m = wagesByMonth(data, 2026);
    expect(m).toHaveLength(12);
    expect(m[0].label).toBe('Apr');
    const nov = m.find((x) => x.key === '2026-11')!;
    expect(nov.wages).toBe(1200);
    expect(nov.advances).toBe(1500);
  });

  it('builds the weekly report from the shared payroll maths', () => {
    const r = painterWeekly(data, '2026-11-16', '2026-11-22', '16–22 Nov');
    const ravi = r.tables[0].rows.find((x) => x[0] === 'Ravi')!;
    expect(ravi[1]).toBe(1.5);
    expect(ravi[2]).toBe(1200);
    expect(ravi[7]).toBe(0);
    const mani = r.tables[0].rows.find((x) => x[0] === 'Mani')!;
    expect(mani[5]).toBe(0); // the earlier advance is bigger than what was earned
  });

  it('shows who is owed and who owes an advance', () => {
    const r = painterBalances(data, '2026-11-23', '2026-11-29');
    const mani = r.tables[0].rows.find((x) => x[0] === 'Mani')!;
    expect(mani[3]).toBe(-700);
    expect(r.tables[0].rows.find((x) => x[0] === 'Ravi')).toBeUndefined();
  });

  it('splits payouts by mode and lists casual days', () => {
    const r = paymentModes(data, 2026);
    expect(r.tables[0].rows.map((x) => x[0])).toEqual(['Cash', 'PhonePe']);
    const c = casualWork(data, 2026);
    expect(c.tables[0].rows).toHaveLength(1);
    expect(c.tables[0].rows[0][1]).toBe('Mani');
  });

  it('renders HTML and CSV that keep numbers usable', () => {
    const r = painterWeekly(data, '2026-11-16', '2026-11-22', '16–22 Nov');
    expect(reportHtml(r, 'Sri Maha <Painting>')).toContain('Sri Maha &lt;Painting&gt;');
    const csv = reportCsv(r);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Ravi,1.5,1200');
  });
});

describe('site profit preview', () => {
  it('points the phone preview at the Profit column', () => {
    const { siteProfit } = jest.requireActual('./logic') as typeof import('./logic');
    const r = siteProfit({ ...data, sites: [] });
    const t = r.tables[0];
    expect(t.columns[t.previewColumn!].header).toBe('Profit');
  });
});
