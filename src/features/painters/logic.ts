/** Painters, advances: pure helpers (tested in logic.test.ts). */
import { calculateWeekRange, computeWorkerWeeklyStatement } from '@shared/lib/calculators/payroll-calculator';
import type { Attendance, Labour, SalaryAdvance, WeeklyPayment } from '@shared/types';
import { toWeb, type AdvanceRow, type PaymentRow } from '@/features/today/summary';
import type { AttendanceRow, LabourRow } from '@/features/attendance/register';
import type { ChipTone } from '@/components/Surfaces';

export const isActivePainter = (l: LabourRow) => l.is_active && !l.is_deleted;

/** Where each painter works today: site id, null for casual, undefined if not marked. */
export function whereToday(attendanceToday: AttendanceRow[]): Map<string, string | null> {
  const m = new Map<string, string | null>();
  for (const a of attendanceToday) if (a.shift_count > 0) m.set(a.labour_id, a.is_casual_work ? null : a.site_id);
  return m;
}

export type PainterFilter = 'all' | 'inactive' | string; // string = a role

export function filterPainters(labours: LabourRow[], filter: PainterFilter, query: string): LabourRow[] {
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  return labours
    .filter((l) => (filter === 'inactive' ? !isActivePainter(l) : isActivePainter(l)))
    .filter((l) => filter === 'all' || filter === 'inactive' || l.role === filter)
    .filter((l) => !q || l.name.toLowerCase().includes(q) || (digits.length >= 3 && l.phone_number.replace(/\D/g, '').includes(digits)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Role filter chips with counts, most common first (canvas: "Master 3 · Painter 12 …"). */
export function roleCounts(labours: LabourRow[]): { role: string; count: number }[] {
  const m = new Map<string, number>();
  for (const l of labours.filter(isActivePainter)) m.set(l.role, (m.get(l.role) ?? 0) + 1);
  return [...m.entries()].map(([role, count]) => ({ role, count })).sort((a, b) => b.count - a.count || a.role.localeCompare(b.role));
}

export const maskAccount = (v?: string | null) => (v ? `•••• ${v.replace(/\D/g, '').slice(-4)}` : '—');

/** "+91 98765 43210" → "919876543210" for wa.me; tel: keeps the + form. */
export function phoneLinks(phone: string) {
  const d = phone.replace(/\D/g, '');
  const national = d.length > 10 ? d.slice(-10) : d;
  return { tel: `tel:+91${national}`, whatsapp: `https://wa.me/91${national}`, valid: national.length === 10 };
}

export type WeekLine = { weekStart: string; weekEnd: string; label: string; shifts: number; amount: number; status: string; tone: ChipTone };

/**
 * One painter's money picture from the shared payroll calculator:
 * owed now (this week's remaining balance, arrears included) and the last weeks.
 */
export function painterLedger(input: {
  labour: LabourRow; today: string; weeks: number;
  attendance: AttendanceRow[]; advances: AdvanceRow[]; payments: PaymentRow[];
}) {
  const labour = toWeb<Labour>([input.labour])[0];
  const att = toWeb<Attendance>(input.attendance.filter((a) => a.labour_id === input.labour.id));
  const adv = toWeb<SalaryAdvance>(input.advances.filter((a) => a.labour_id === input.labour.id));
  const pay = toWeb<WeeklyPayment>(input.payments.filter((p) => p.labour_id === input.labour.id));

  const lines: WeekLine[] = [];
  let ref = new Date(`${input.today}T12:00:00`);
  for (let i = 0; i < input.weeks; i++) {
    const w = calculateWeekRange(ref);
    const s = computeWorkerWeeklyStatement(labour, w.weekStartDate, w.weekEndDate, att, adv, pay);
    const [status, tone]: [string, ChipTone] = s.noDues
      ? ['No dues', 'mute']
      : s.isFullySettled ? ['Paid', 'ok']
      : s.amountPaid > 0 ? ['Part paid', 'warn']
      : ['To pay', 'warn'];
    lines.push({ weekStart: w.weekStartDate, weekEnd: w.weekEndDate, label: w.weekLabel, shifts: s.totalShiftsWorked, amount: s.totalPayableAmount, status, tone });
    ref = new Date(ref.getTime() - 7 * 86_400_000);
  }
  const current = computeWorkerWeeklyStatement(labour, lines[0].weekStart, lines[0].weekEnd, att, adv, pay);
  return { owedNow: current.remainingPendingBalance, advanceCarried: current.advanceCarriedForward, lines };
}

export function shiftsInMonth(attendance: AttendanceRow[], labourId: string, today: string): number {
  const month = today.slice(0, 7);
  return attendance.filter((a) => a.labour_id === labourId && a.date.startsWith(month)).reduce((s, a) => s + Number(a.shift_count), 0);
}

export type AdvanceGroup = { labourId: string; name: string; total: number; items: AdvanceRow[] };

export function groupAdvances(advances: AdvanceRow[], labours: LabourRow[], settled: boolean): AdvanceGroup[] {
  const names = new Map(labours.map((l) => [l.id, l.name]));
  const g = new Map<string, AdvanceGroup>();
  for (const a of advances.filter((x) => x.is_settled === settled)) {
    const cur = g.get(a.labour_id) ?? { labourId: a.labour_id, name: names.get(a.labour_id) ?? 'Painter', total: 0, items: [] };
    cur.total += Number(a.amount);
    cur.items.push(a);
    g.set(a.labour_id, cur);
  }
  for (const v of g.values()) v.items.sort((a, b) => a.date.localeCompare(b.date));
  return [...g.values()].sort((a, b) => b.total - a.total);
}
