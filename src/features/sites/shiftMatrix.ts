/**
 * Project "Crew & shifts": the web's Weekly Attendance & Shift Grid for one site.
 * Built from attendance (what was worked), not the crew plan.
 */
import type { AttendanceRow, LabourRow } from '@/features/attendance/register';

export type MatrixRow = {
  labour: LabourRow;
  /** This site's attendance row for each date, or null. */
  cells: (AttendanceRow | null)[];
  shifts: number;
  wage: number;
};

export type ShiftMatrix = {
  rows: MatrixRow[];
  days: { shifts: number; painters: number; cost: number }[];
  shifts: number;
  wage: number;
  painters: number;
};

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/**
 * Painters who worked this site in the week (or every active painter with showAll),
 * sorted by shifts then name.
 */
export function shiftMatrix(attendance: AttendanceRow[], labours: LabourRow[], siteId: string, dates: string[], showAll = false): ShiftMatrix {
  const here = attendance.filter((a) => a.site_id === siteId && !a.is_casual_work && dates.includes(a.date) && Number(a.shift_count) > 0);
  const worked = new Set(here.map((a) => a.labour_id));
  const people = labours.filter((l) => worked.has(l.id) || (showAll && l.is_active && !l.is_deleted));
  const rows = people.map((labour): MatrixRow => {
    const cells = dates.map((d) => here.find((a) => a.labour_id === labour.id && a.date === d) ?? null);
    return {
      labour, cells,
      shifts: sum(cells.map((c) => Number(c?.shift_count ?? 0))),
      wage: sum(cells.map((c) => Number(c?.wage_for_day ?? 0))),
    };
  }).sort((a, b) => b.shifts - a.shifts || a.labour.name.localeCompare(b.labour.name));
  const days = dates.map((d) => {
    const on = here.filter((a) => a.date === d);
    return { shifts: sum(on.map((a) => Number(a.shift_count))), painters: new Set(on.map((a) => a.labour_id)).size, cost: sum(on.map((a) => Number(a.wage_for_day))) };
  });
  return { rows, days, shifts: sum(days.map((d) => d.shifts)), wage: sum(days.map((d) => d.cost)), painters: worked.size };
}

/** "1.5", "0.5", "2": shifts as the web prints them. */
export const shiftText = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

/** Plain-text weekly work report to paste in WhatsApp (web: Copy Work Report). */
export function workReport(siteName: string, range: string, m: ShiftMatrix, dayLabels: string[], withWages: boolean): string {
  const lines = [`*${siteName}* — work report`, range, ''];
  for (const r of m.rows.filter((x) => x.shifts > 0)) {
    const days = r.cells.map((c, i) => (c ? `${dayLabels[i]} ${shiftText(Number(c.shift_count))}` : null)).filter(Boolean).join(', ');
    lines.push(`• ${r.labour.name}: ${shiftText(r.shifts)} shifts (${days})${withWages ? ` — ₹${r.wage.toLocaleString('en-IN')}` : ''}`);
  }
  lines.push('', `Total: ${shiftText(m.shifts)} shifts by ${m.painters} ${m.painters === 1 ? 'painter' : 'painters'}${withWages ? ` · ₹${m.wage.toLocaleString('en-IN')}` : ''}`);
  return lines.join('\n');
}
