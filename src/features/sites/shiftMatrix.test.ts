import { shiftMatrix, shiftText, workReport } from './shiftMatrix';
import type { AttendanceRow, LabourRow } from '@/features/attendance/register';

const lab = (id: string, name: string, active = true) => ({ id, name, role: 'Painter', daily_wage: 800, is_active: active, is_deleted: false } as LabourRow);
const att = (labour_id: string, date: string, shift_count: number, wage_for_day: number, site_id: string | null = 'S1') =>
  ({ id: `${labour_id}-${date}-${site_id}`, labour_id, date, shift_count, wage_for_day, site_id, is_casual_work: site_id === null } as AttendanceRow);

const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
const labours = [lab('b', 'Balraam'), lab('u', 'Bula ali'), lab('r', 'Rukul'), lab('x', 'Idle')];
const attendance = [
  att('b', '2026-12-14', 1.5, 1200), att('b', '2026-12-15', 1.5, 1200),
  att('u', '2026-12-15', 1.5, 1125), att('r', '2026-12-15', 1.5, 1125),
  att('r', '2026-12-16', 1, 750, 'S2'), // other site
  att('u', '2026-12-21', 1, 750), // next week
];

describe('project shift matrix', () => {
  it('matches the web grid: rows, day totals and week totals for one site', () => {
    const m = shiftMatrix(attendance, labours, 'S1', dates);
    expect(m.rows.map((r) => [r.labour.name, r.shifts, r.wage])).toEqual([['Balraam', 3, 2400], ['Bula ali', 1.5, 1125], ['Rukul', 1.5, 1125]]);
    expect(m.days.slice(0, 3)).toEqual([{ shifts: 1.5, painters: 1, cost: 1200 }, { shifts: 4.5, painters: 3, cost: 3450 }, { shifts: 0, painters: 0, cost: 0 }]);
    expect([m.shifts, m.wage, m.painters]).toEqual([6, 4650, 3]);
  });

  it('adds painters with no shifts when showing everyone', () => {
    const m = shiftMatrix(attendance, labours, 'S1', dates, true);
    expect(m.rows.map((r) => r.labour.name)).toEqual(['Balraam', 'Bula ali', 'Rukul', 'Idle']);
  });

  it('writes a shareable work report', () => {
    const m = shiftMatrix(attendance, labours, 'S1', dates);
    const text = workReport('Sridhar', '14–20 Dec', m, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], true);
    expect(text).toContain('• Balraam: 3 shifts (Mon 1.5, Tue 1.5) — ₹2,400');
    expect(text).toContain('Total: 6 shifts by 3 painters · ₹4,650');
    expect(shiftText(0.5)).toBe('0.5');
  });
});
