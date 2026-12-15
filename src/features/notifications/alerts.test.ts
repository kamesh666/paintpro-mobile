import { buildAlerts, type AlertInput } from './alerts';
import type { AttendanceRow } from '@/features/attendance/register';
import type { WeeklyPayrollOverviewSummary } from '@shared/types/payroll';

const att = (labour_id: string, site_id: string | null, shift_count = 1, wage_for_day = 800, date = '2026-12-19') =>
  ({ id: `${labour_id}-${date}`, labour_id, site_id, date, shift_count, wage_for_day, is_casual_work: site_id === null } as AttendanceRow);
const week = (p: Partial<WeeklyPayrollOverviewSummary>) => ({ weekStartDate: '2026-12-14', weekLabel: '14–20 Dec', totalRemainingPending: 0, pendingCount: 0, totalDisbursed: 0, ...p } as WeeklyPayrollOverviewSummary);

const base = (p: Partial<AlertInput> = {}): AlertInput => ({
  now: new Date(2026, 11, 19, 18, 0), // Saturday 6 PM
  sites: [
    { id: 'S1', site_name: 'Sridhar', status: 'Ongoing', site_type: 'Contract' },
    { id: 'S2', site_name: 'Kumar', status: 'Ongoing', site_type: 'Contract' },
    { id: 'S3', site_name: 'Old', status: 'Completed', site_type: 'Contract' },
  ],
  attendance: [att('a', 'S1', 1.5, 1200), att('b', 'S1'), att('c', null, 1, 700)],
  budgetUsed: new Map([['S1', 87], ['S2', 104]]),
  seesMoney: true,
  thisWeek: week({ totalRemainingPending: 48200, pendingCount: 14, totalDisbursed: 5000 }),
  lastWeek: week({ weekStartDate: '2026-12-07', weekLabel: '7–13 Dec', totalRemainingPending: 6300, pendingCount: 3 }),
  sync: { pending: 0, failed: 0, lastSyncedAt: Date.now() },
  ...p,
});

describe('notification alerts', () => {
  it('lists the owner’s alerts for a Saturday evening', () => {
    const a = buildAlerts(base());
    expect(a.map((x) => x.id)).toEqual(['attendance-2026-12-19', 'summary-2026-12-19', 'pay-2026-12-14', 'arrears-2026-12-07', 'budget-S1-85', 'budget-S2-100']);
    expect(a[0].title).toBe('Attendance not marked at Kumar');
    expect(a[1].title).toBe('Today: 3 workers · 3.5 shifts · ₹2,700');
    expect(a[1].body).toBe('Sridhar 2 · Casual 1');
    expect(a[2].title).toBe('Pay due this week: ₹48,200');
    expect(a[5].title).toBe('Kumar is over budget');
  });

  it('waits until 10 AM for attendance and until Saturday for pay', () => {
    const ids = buildAlerts(base({ now: new Date(2026, 11, 17, 9, 0) })).map((x) => x.id); // Thursday 9 AM
    expect(ids.some((x) => x.startsWith('attendance'))).toBe(false);
    expect(ids.some((x) => x.startsWith('pay'))).toBe(false);
  });

  it('hides money from supervisors', () => {
    const a = buildAlerts(base({ seesMoney: false }));
    expect(a.map((x) => x.kind)).toEqual(['attendance', 'summary']);
    expect(a[1].title).toBe('Today: 3 workers · 3.5 shifts');
  });

  it('puts sync problems first', () => {
    expect(buildAlerts(base({ sync: { pending: 2, failed: 2, lastSyncedAt: null } }))[0].title).toBe("2 entries couldn't be sent");
    const stale = buildAlerts(base({ sync: { pending: 1, failed: 0, lastSyncedAt: new Date(2026, 11, 18, 10).getTime() } }))[0];
    expect(stale.title).toBe('1 entry waiting to send');
  });
});
