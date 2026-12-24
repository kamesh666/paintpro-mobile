import { DEFAULT_PLAN, plan, planSummary, shiftWage, teamAverageWage, type PlanInput } from './profit';

const base: PlanInput = { ...DEFAULT_PLAN, teamWage: 788 };

describe('profit planner (same as web)', () => {
  it('matches the web screen: ₹1 lakh, 20%, 5% buffer, ₹788 a shift, 10 days', () => {
    const r = plan(base);
    expect(r).toMatchObject({ profit: 20000, buffer: 5000, labour: 75000, shifts: 95, exactShifts: 95.2, crew: 10, days: 10, daily: 7880, weekly: 47280 });
    expect(r.weeks.toFixed(1)).toBe('1.7');
    expect(r.crewRows.find((c) => c.crew === 2)).toMatchObject({ days: 48, daily: 1576, weekly: 9456 });
    expect(r.crewRows.find((c) => c.crew === 5)?.days).toBe(19);
    expect(r.marginRows.map((m) => m.shifts)).toEqual([101, 95, 88, 82, 76]);
    expect(r.marginRows.map((m) => m.daysWith5)).toEqual([21, 19, 18, 17, 16]);
  });

  it('works out days for a crew you have', () => {
    const r = plan({ ...base, direction: 'crew', crew: 4 });
    expect(r).toMatchObject({ crew: 4, days: 24 });
  });

  it('leaves the buffer out when switched off', () => {
    expect(plan({ ...base, buffer: false })).toMatchObject({ buffer: 0, labour: 80000, shifts: 101 });
  });

  it('never goes below zero', () => {
    expect(plan({ ...base, marginPct: 99 })).toMatchObject({ labour: 0, shifts: 0, crew: 0 });
  });

  it('works out the wage from a custom rate or a crew mix', () => {
    expect(shiftWage({ ...base, wageMode: 'custom', customWage: 650 })).toBe(650);
    expect(shiftWage({ ...base, wageMode: 'custom', customWage: 0 })).toBe(800);
    expect(shiftWage({ ...base, wageMode: 'mix' })).toBe(730); // (900×20 + 750×60 + 500×20) / 100
  });

  it('averages the active roster', () => {
    const rows = [{ daily_wage: 800, is_active: true }, { daily_wage: '700', is_active: true }, { daily_wage: 2000, is_active: false }, { daily_wage: 9999, is_deleted: true }];
    expect(teamAverageWage(rows)).toEqual({ wage: 750, count: 2 });
    expect(teamAverageWage([])).toEqual({ wage: 800, count: 0 });
  });

  it('writes a summary to share', () => {
    const t = planSummary(base, plan(base), (n) => `₹${n}`);
    expect(t).toContain('Max labour budget: ₹75000');
    expect(t).toContain('Timeline: 10 working days (~1.7 weeks at 6 days a week)');
  });
});
