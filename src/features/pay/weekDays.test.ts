import { leaveDays, weekDays } from './weekDays';
import { salarySlipHtml } from './slip';
import type { WorkerWeeklyStatement } from '@shared/types/payroll';

const a = (date: string, shift: number, site = 's') => ({ id: date + site, date, shift_count: shift, site_id: site });

describe('weekDays', () => {
  it('lists every day up to today and marks unmarked days as leave', () => {
    // Mon 14 Dec 2026 – Sun 20 Dec; today Thu 17.
    const days = weekDays('2026-12-14', [a('2026-12-15', 1.5), a('2026-12-16', 1.5)], '2026-12-17');
    expect(days.map((d) => [d.date.slice(8), d.status])).toEqual([['14', 'leave'], ['15', 'worked'], ['16', 'worked'], ['17', 'notMarked']]);
    expect(leaveDays(days)).toBe(1);
  });
  it('counts a day marked with 0 shifts and an unmarked Sunday as leave, but not days before joining', () => {
    const days = weekDays('2026-12-14', [a('2026-12-17', 0), a('2026-12-18', 1)], '2026-12-21', '2026-12-15T09:00:00Z');
    expect(days.map((d) => d.status)).toEqual(['notJoined', 'leave', 'leave', 'leave', 'worked', 'leave', 'leave']);
    expect(leaveDays(days)).toBe(5);
  });
});


describe('salary slip days', () => {
  it('lists leave days with the worked ones', () => {
    const s = {
      labour: { id: 'l', name: 'Rukul', role: 'Painter', daily_wage: 750, joined_date: '2026-01-01' },
      weekStartDate: '2026-12-14', weekEndDate: '2026-12-20',
      weekAttendance: [{ ...a('2026-12-15', 1.5), is_casual_work: false, wage_for_day: 1125 }],
      totalShiftsWorked: 1.5, totalDaysWorked: 1, totalPayableAmount: 1125, amountPaid: 0, unsettledAdvances: [], laterAdvances: [],
    } as unknown as WorkerWeeklyStatement;
    const html = salarySlipHtml(s, { business: 'Sri Maha', siteName: () => 'Sridhar', weekLabel: '14 – 20 Dec', today: '2026-12-17' });
    expect(html).toContain('Leave');
    // Mon 14 and Wed 16 unmarked; today (Thu 17) not yet.
    expect(html).toContain('1 day · 1.5 shifts · 2 leave');
    expect(html).toContain('Not marked yet');
    expect(html.indexOf('Mon')).toBeLessThan(html.indexOf('Tue'));
  });
});
