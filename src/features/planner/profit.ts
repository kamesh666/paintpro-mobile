/**
 * Contract labour budget & profit planner — the same maths as the web's
 * LabourBudgetProfitCalculator (PaintPro-Web/src/components/sites), so both apps agree:
 * contract value − target profit − safety buffer = labour budget; ÷ shift wage = man-shifts;
 * ÷ days = crew, or ÷ crew = days.
 */
export type WageMode = 'team' | 'custom' | 'mix';
export type Direction = 'days' | 'crew';

export type MixRole = { wage: number; share: number };
export type PlanInput = {
  contract: number;
  marginPct: number;
  buffer: boolean;
  bufferPct: number;
  wageMode: WageMode;
  teamWage: number;
  customWage: number;
  mix: { master: MixRole; painter: MixRole; helper: MixRole };
  direction: Direction;
  targetDays: number;
  crew: number;
  weekDays: 6 | 7;
};

export const CONTRACT_PRESETS = [50000, 100000, 200000, 350000, 500000, 1000000];
export const MARGIN_PRESETS = [15, 20, 25, 30, 35, 40];
export const DAY_PRESETS = [5, 7, 10, 14, 21, 30];
export const CREW_SCENARIOS = [2, 3, 4, 5, 6, 8, 10];
export const SCENARIO_MARGINS = [15, 20, 25, 30, 35];

export const DEFAULT_PLAN: Omit<PlanInput, 'teamWage'> = {
  contract: 100000, marginPct: 20, buffer: true, bufferPct: 5,
  wageMode: 'team', customWage: 800,
  mix: { master: { wage: 900, share: 20 }, painter: { wage: 750, share: 60 }, helper: { wage: 500, share: 20 } },
  direction: 'days', targetDays: 10, crew: 5, weekDays: 6,
};

/** Average shift wage of the active roster, as the web works it out; 800 when there is none. */
export function teamAverageWage(labours: { daily_wage: number | string | null; is_active?: boolean | null; is_deleted?: boolean | null }[]): { wage: number; count: number } {
  const live = labours.filter((l) => !l.is_deleted);
  const active = live.filter((l) => l.is_active !== false);
  const use = active.length ? active : live;
  if (!use.length) return { wage: 800, count: 0 };
  const total = use.reduce((s, l) => s + (Number(l.daily_wage) || 0), 0);
  return { wage: Math.round(total / use.length) || 800, count: use.length };
}

export function shiftWage(p: Pick<PlanInput, 'wageMode' | 'teamWage' | 'customWage' | 'mix'>): number {
  if (p.wageMode === 'custom') return p.customWage > 0 ? p.customWage : 800;
  if (p.wageMode === 'mix') {
    const { master, painter, helper } = p.mix;
    const weight = master.share + painter.share + helper.share || 100;
    return Math.round((master.wage * master.share + painter.wage * painter.share + helper.wage * helper.share) / weight);
  }
  return p.teamWage || 800;
}

const shiftsFor = (budget: number, wage: number) => (wage > 0 ? Math.floor(budget / wage) : 0);

export function plan(p: PlanInput) {
  const wage = shiftWage(p);
  const profit = Math.round((p.contract * p.marginPct) / 100);
  const buffer = p.buffer ? Math.round((p.contract * p.bufferPct) / 100) : 0;
  const labour = Math.max(0, p.contract - profit - buffer);
  const shifts = shiftsFor(labour, wage);
  const exactShifts = wage > 0 ? Number((labour / wage).toFixed(1)) : 0;
  const crewForDays = p.targetDays > 0 && shifts > 0 ? Math.ceil(shifts / p.targetDays) : 0;
  const daysForCrew = p.crew > 0 && shifts > 0 ? Math.ceil(shifts / p.crew) : 0;
  const crew = p.direction === 'days' ? crewForDays : p.crew;
  const days = p.direction === 'days' ? p.targetDays : daysForCrew;
  const weeks = p.weekDays > 0 ? days / p.weekDays : 0;
  const daily = crew * wage;

  const crewRows = CREW_SCENARIOS.map((c) => {
    const d = shifts > 0 ? Math.ceil(shifts / c) : 0;
    return { crew: c, days: d, weeks: p.weekDays > 0 ? d / p.weekDays : 0, daily: c * wage, weekly: c * wage * p.weekDays };
  });
  const marginRows = SCENARIO_MARGINS.map((m) => {
    const pr = Math.round((p.contract * m) / 100);
    const lb = Math.max(0, p.contract - pr - buffer);
    const sh = shiftsFor(lb, wage);
    return { margin: m, profit: pr, labour: lb, shifts: sh, daysWith5: sh > 0 ? Math.ceil(sh / 5) : 0 };
  });

  const pct = (n: number) => (p.contract > 0 ? (n / p.contract) * 100 : 0);
  return {
    wage, profit, buffer, labour, shifts, exactShifts, crew, days, weeks, daily, weekly: daily * p.weekDays,
    exactCrew: p.targetDays > 0 && shifts > 0 ? shifts / p.targetDays : 0,
    split: { profit: pct(profit), labour: pct(labour), buffer: pct(buffer) },
    crewRows, marginRows,
  };
}
export type Plan = ReturnType<typeof plan>;

/** The web's "Copy Summary" text, for WhatsApp or notes. */
export function planSummary(p: PlanInput, r: Plan, inr: (n: number) => string): string {
  return [
    '*Contract labour budget & profit plan*',
    `Contract value: ${inr(p.contract)}`,
    `Target profit (${p.marginPct}%): ${inr(r.profit)}`,
    ...(p.buffer ? [`Safety buffer (${p.bufferPct}%): ${inr(r.buffer)}`] : []),
    `Max labour budget: ${inr(r.labour)}`,
    `Shift wage: ${inr(r.wage)}/shift`,
    '',
    `Man-shifts allowed: ${r.shifts}`,
    `Crew: ${r.crew} painters a day`,
    `Timeline: ${r.days} working days (~${r.weeks.toFixed(1)} weeks at ${p.weekDays} days a week)`,
    `Wages a day: ${inr(r.daily)}`,
    `Wages a week: ${inr(r.weekly)}`,
  ].join('\n');
}
