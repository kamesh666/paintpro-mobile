/**
 * Today screen figures, pure. Same sources as the web dashboard
 * (useDashboardSummary.ts): today's attendance, the weekly payroll overview from
 * the shared payroll calculator, and unsettled advances.
 */
import { calculateWeekRange, computeWeeklyPayrollOverview } from '@shared/lib/calculators/payroll-calculator';
import type { Attendance, Labour, SalaryAdvance, WeeklyPayment } from '@shared/types';
import type { Database } from '@shared/types/database';

type T = Database['public']['Tables'];
export type AdvanceRow = T['advances']['Row'];
export type PaymentRow = T['weekly_payments']['Row'];
type LabourRow = T['labours']['Row'];
type AttendanceRow = T['attendance']['Row'];

/** DB rows use null where the web types use undefined. */
export function toWeb<W>(rows: object[]): W[] {
  return rows.map((r) => {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) o[k] = v === null ? undefined : v;
    return o as W;
  });
}

export type TodaySummary = {
  workingToday: number;
  crewSize: number;
  wagesToday: number;
  /** Net payable for this week (web: weeklyPayrollLiability.netPayableDue). null = not visible to this role. */
  dueThisWeek: number | null;
  weekLabel: string;
  advancesOut: number;
  bySite: Map<string | null, { painters: number; shifts: number }>;
  toRecover: { labourId: string; name: string; count: number; amount: number; since: string }[];
};

export function computeTodaySummary(input: {
  today: string;
  labours: LabourRow[];
  attendance: AttendanceRow[]; // all known rows (today's are picked out)
  advances: AdvanceRow[];
  payments: PaymentRow[] | null; // null when the role can't see payroll
}): TodaySummary {
  const { today, labours, attendance, advances, payments } = input;
  const active = labours.filter((l) => l.is_active && !l.is_deleted);
  const activeIds = new Set(active.map((l) => l.id));
  const todays = attendance.filter((a) => a.date === today && a.shift_count > 0 && activeIds.has(a.labour_id));

  const bySite = new Map<string | null, { painters: number; shifts: number }>();
  for (const a of todays) {
    const key = a.is_casual_work ? null : a.site_id;
    const cur = bySite.get(key) ?? { painters: 0, shifts: 0 };
    bySite.set(key, { painters: cur.painters + 1, shifts: cur.shifts + a.shift_count });
  }

  const week = calculateWeekRange(today);
  const dueThisWeek = payments
    ? computeWeeklyPayrollOverview(
        toWeb<Labour>(labours), week.weekStartDate, week.weekEndDate,
        toWeb<Attendance>(attendance), toWeb<SalaryAdvance>(advances), toWeb<WeeklyPayment>(payments),
      ).totalNetPayable
    : null;

  const names = new Map(labours.map((l) => [l.id, l.name]));
  const open = advances.filter((a) => !a.is_settled);
  const grouped = new Map<string, { labourId: string; name: string; count: number; amount: number; since: string }>();
  for (const a of open) {
    const g = grouped.get(a.labour_id) ?? { labourId: a.labour_id, name: names.get(a.labour_id) ?? 'Painter', count: 0, amount: 0, since: a.date };
    g.count += 1;
    g.amount += Number(a.amount);
    if (a.date < g.since) g.since = a.date;
    grouped.set(a.labour_id, g);
  }

  return {
    workingToday: new Set(todays.map((a) => a.labour_id)).size,
    crewSize: active.length,
    wagesToday: todays.reduce((s, a) => s + Number(a.wage_for_day), 0),
    dueThisWeek,
    weekLabel: week.weekLabel,
    advancesOut: open.reduce((s, a) => s + Number(a.amount), 0),
    bySite,
    toRecover: [...grouped.values()].sort((a, b) => b.amount - a.amount),
  };
}
