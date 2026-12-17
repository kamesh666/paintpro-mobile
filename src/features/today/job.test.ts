import { todayJob } from './job';
import type { AlertInput } from '@/features/notifications/alerts';
import type { WeeklyPayrollOverviewSummary } from '@shared/types/payroll';

const site = (id: string, status = 'Ongoing') => ({ id, site_name: `Site ${id}`, status, site_type: 'Contract' });
const att = (siteId: string, date: string) => ({ id: siteId + date, labour_id: 'l', date, shift_count: 1, wage_for_day: 900, site_id: siteId, is_casual_work: false }) as unknown as AlertInput['attendance'][number];
const week = (over: Partial<WeeklyPayrollOverviewSummary>) => ({ weekStartDate: '2026-12-14', weekLabel: '14 – 20 Dec', totalNetPayable: 27000, totalRemainingPending: 27000, totalDisbursed: 0, pendingCount: 9, ...over }) as WeeklyPayrollOverviewSummary;
const input = (now: Date, over: Partial<AlertInput> = {}): AlertInput => ({
  now, sites: [site('a'), site('b'), site('c'), site('d', 'Completed')], attendance: [], budgetUsed: new Map(), seesMoney: true,
  thisWeek: null, lastWeek: null, sync: { pending: 0, failed: 0, lastSyncedAt: null }, ...over,
});

describe("today's job", () => {
  it('tracks attendance across ongoing sites and points at the first one left', () => {
    const thu = new Date(2026, 11, 17, 9);
    const j = todayJob(input(thu, { attendance: [att('a', '2026-12-17')] }), { canMark: true });
    expect(j).toMatchObject({ total: 1, done: 0, allDone: false });
    expect(j.steps[0]).toMatchObject({ detail: '1 of 3 sites marked · Site b and 1 more left', href: { pathname: '/attendance', params: { site: 'b' } } });
    const all = todayJob(input(thu, { attendance: ['a', 'b', 'c'].map((s) => att(s, '2026-12-17')) }), { canMark: true });
    expect(all).toMatchObject({ allDone: true, done: 1 });
    expect(todayJob(input(new Date(2026, 11, 20, 9)), { canMark: true }).total).toBe(0); // Sunday
    expect(todayJob(input(thu), { canMark: false }).total).toBe(0);
  });

  it('adds pay on Saturday and last week’s pay any day', () => {
    const sat = new Date(2026, 11, 19, 17);
    const j = todayJob(input(sat, { thisWeek: week({}), lastWeek: week({ weekLabel: '7 – 13 Dec', totalRemainingPending: 1500, pendingCount: 1 }) }), { canMark: false });
    expect(j.steps.map((s) => [s.key, s.done])).toEqual([['arrears', false], ['pay', false]]);
    expect(j.steps[1].detail).toBe('₹27,000 to 9 workers');
    const paid = todayJob(input(sat, { thisWeek: week({ totalRemainingPending: 0, totalDisbursed: 27000 }) }), { canMark: false });
    expect(paid).toMatchObject({ allDone: true, steps: [{ detail: 'All paid · ₹27,000' }] });
    expect(todayJob(input(sat, { seesMoney: false, thisWeek: week({}) }), { canMark: false }).total).toBe(0);
  });
});
