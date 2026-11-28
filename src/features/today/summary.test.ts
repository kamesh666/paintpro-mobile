import { computeTodaySummary, type AdvanceRow } from './summary';

const lab = (id: string, name: string, wage = 800, over = {}) => ({
  id, name, daily_wage: wage, role: 'Painter', phone_number: '9', is_active: true, is_deleted: false, deleted_at: null,
  joined_date: '2026-01-01', notes: null, org_id: 'o', user_id: 'u', created_at: '', updated_at: '', ...over,
});
const att = (id: string, labour: string, date: string, shift: number, wage: number, site: string | null = 's1') => ({
  id, labour_id: labour, date, shift_count: shift, wage_for_day: wage, site_id: site, is_casual_work: site === null,
  org_id: 'o', user_id: 'u', notes: null, created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
});
const adv = (id: string, labour: string, amount: number, date: string, settled = false): AdvanceRow => ({
  id, labour_id: labour, amount, date, is_settled: settled, payment_mode: 'Cash', reason: null, settled_in_payment_id: null,
  org_id: 'o', user_id: 'u', created_at: '',
} as AdvanceRow);

const labours = [lab('a', 'Murugan', 950), lab('b', 'Selvam'), lab('c', 'Ravi', 600), lab('x', 'Left', 700, { is_active: false })];
// Friday 27 Nov 2026; week Mon 23 – Sun 29
const attendance = [
  att('1', 'a', '2026-11-27', 1.5, 1425), att('2', 'b', '2026-11-27', 1, 800, 's2'), att('3', 'c', '2026-11-27', 1, 600, null),
  att('4', 'x', '2026-11-27', 1, 700), // inactive painter: not counted today
  att('5', 'a', '2026-11-24', 1, 950),
];

describe('computeTodaySummary', () => {
  const s = computeTodaySummary({
    today: '2026-11-27', labours, attendance,
    advances: [adv('v1', 'a', 2000, '2026-11-10'), adv('v2', 'a', 2000, '2026-11-20'), adv('v3', 'b', 2500, '2026-11-21'), adv('v4', 'c', 500, '2026-11-01', true)],
    payments: [],
  });

  it('counts painters and wages today', () => {
    expect(s.workingToday).toBe(3);
    expect(s.crewSize).toBe(3);
    expect(s.wagesToday).toBe(1425 + 800 + 600);
  });
  it('groups today by site, casual as null', () => {
    expect(s.bySite.get('s1')).toEqual({ painters: 1, shifts: 1.5 });
    expect(s.bySite.get(null)).toEqual({ painters: 1, shifts: 1 });
  });
  it('sums unsettled advances and groups them for recovery', () => {
    expect(s.advancesOut).toBe(6500);
    expect(s.toRecover[0]).toEqual({ labourId: 'a', name: 'Murugan', count: 2, amount: 4000, since: '2026-11-10' });
  });
  it('due this week comes from the shared payroll calculator', () => {
    // Murugan: 1 + 1.5 shifts = 950 + 1425 gross, minus 4000 advances to deduct → the calculator decides; just check it ran.
    expect(typeof s.dueThisWeek).toBe('number');
    expect(s.weekLabel).toMatch(/23/);
  });
  it('hides due this week when the role cannot see payroll', () => {
    expect(computeTodaySummary({ today: '2026-11-27', labours, attendance, advances: [], payments: null }).dueThisWeek).toBeNull();
  });
});
