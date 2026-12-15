import { DEFAULT_PREFS, planReminders } from './reminderPlan';
import type { AlertInput } from './alerts';
import type { AttendanceRow } from '@/features/attendance/register';
import type { WeeklyPayrollOverviewSummary } from '@shared/types/payroll';

const on = { ...DEFAULT_PREFS, enabled: true };
const att = (labour_id: string, site_id: string, date: string) =>
  ({ id: `${labour_id}-${date}`, labour_id, site_id, date, shift_count: 1, wage_for_day: 800, is_casual_work: false } as AttendanceRow);
const input = (now: Date, p: Partial<AlertInput> = {}): AlertInput => ({
  now,
  sites: [{ id: 'S1', site_name: 'Sridhar', status: 'Ongoing', site_type: 'Contract' }, { id: 'S2', site_name: 'Kumar', status: 'Ongoing', site_type: 'Contract' }],
  attendance: [], budgetUsed: new Map(), seesMoney: true,
  thisWeek: { weekStartDate: '2026-12-14', weekLabel: '14–20 Dec', totalRemainingPending: 48200, pendingCount: 14 } as WeeklyPayrollOverviewSummary,
  lastWeek: null, sync: { pending: 0, failed: 0, lastSyncedAt: null }, ...p,
});

describe('phone reminder plan', () => {
  it('is empty until reminders are turned on', () => {
    expect(planReminders(input(new Date(2026, 11, 15, 8)), DEFAULT_PREFS)).toEqual([]);
  });

  it('plans a week from Tuesday 8 AM, skipping Sunday, with today’s figures today', () => {
    const r = planReminders(input(new Date(2026, 11, 15, 8), { attendance: [att('a', 'S1', '2026-12-15')] }), on);
    const ids = r.map((x) => x.id);
    expect(ids.slice(0, 2)).toEqual(['att-2026-12-15', 'sum-2026-12-15']);
    expect(r[0].title).toBe('Attendance not marked at Kumar');
    expect(r[1].title).toBe('Today: 1 worker · 1 shift · ₹800');
    expect(ids).toContain('pay-2026-12-19');
    expect(r.find((x) => x.id === 'pay-2026-12-19')!.title).toBe('Pay due this week: ₹48,200');
    expect(ids).toContain('arr-2026-12-21');
    expect(ids.some((x) => x.endsWith('2026-12-20'))).toBe(false); // Sunday
    expect(r.find((x) => x.id === 'att-2026-12-16')!.title).toBe('Mark today’s attendance');
  });

  it('skips times already past and today’s attendance once every site is marked', () => {
    const r = planReminders(input(new Date(2026, 11, 15, 12), { attendance: [att('a', 'S1', '2026-12-15'), att('b', 'S2', '2026-12-15')] }), on);
    expect(r[0].id).toBe('sum-2026-12-15');
    expect(r.some((x) => x.id === 'att-2026-12-15')).toBe(false);
  });

  it('gives supervisors no pay reminders and no money', () => {
    const r = planReminders(input(new Date(2026, 11, 15, 8), { seesMoney: false, attendance: [att('a', 'S1', '2026-12-15')] }), on);
    expect(r.some((x) => x.url === '/pay')).toBe(false);
    expect(r.find((x) => x.id === 'sum-2026-12-15')!.title).toBe('Today: 1 worker · 1 shift');
  });
});
