/**
 * The attendance sheet: one line per worker per day, with who marked it, who changed it since,
 * and every change. Who did what comes from attendance_history, which the database writes itself;
 * entries from before it was switched on have no history, and say so rather than guess.
 */
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameDay, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { asBusiness, businessFooterHtml, businessHeaderHtml, esc, pdfBaseCss, type BusinessInput } from '@/features/business/business';
import type { CheckinRow } from './checkins';
import type { AttendanceRow } from './register';

export type Snapshot = { site_id: string | null; site_name: string | null; casual: boolean; shifts: number; wage: number; notes: string | null; stage: string | null };
export type HistoryRow = {
  id: number; attendance_id: string; labour_id: string; labour_name: string | null; date: string;
  action: 'added' | 'changed' | 'removed';
  changed_by: string | null; changed_by_name: string | null; changed_by_role: 'Owner' | 'Contractor' | 'Supervisor' | 'System';
  source: 'app' | 'web' | null; before: Snapshot | null; after: Snapshot | null; changed_at: string;
};

export type SheetLine = {
  key: string; date: string; labourId: string; name: string;
  siteId: string | null; place: string; shifts: number; wage: number; stage: string | null; notes: string | null;
  removed: boolean;
  /** Who first marked it; null when that was before history started. */
  marked: HistoryRow | null;
  /** The latest change after it was marked. */
  updated: HistoryRow | null;
  /** Oldest first. */
  events: HistoryRow[];
};

const placeOf = (s: { casual: boolean; site_id: string | null; site_name: string | null }, siteName: Map<string, string>) =>
  s.casual || !s.site_id ? 'Casual work' : siteName.get(s.site_id) ?? s.site_name ?? 'Deleted project';

export function buildSheet(rows: AttendanceRow[], history: HistoryRow[], labourName: Map<string, string>, siteName: Map<string, string>): SheetLine[] {
  // By worker and day, not by row id: removing an entry and marking it again makes a new row.
  const keyOf = (r: { date: string; labour_id: string }) => `${r.date}|${r.labour_id}`;
  const events = new Map<string, HistoryRow[]>();
  for (const h of [...history].sort((a, b) => a.id - b.id)) events.set(keyOf(h), [...(events.get(keyOf(h)) ?? []), h]);

  const line = (key: string, date: string, labourId: string, s: Snapshot, removed: boolean): SheetLine => {
    const ev = events.get(key) ?? [];
    const marked = ev[0]?.action === 'added' ? ev[0] : null;
    const last = ev[ev.length - 1] ?? null;
    return {
      key, date, labourId, removed, events: ev, marked, updated: last && last !== marked ? last : null,
      name: labourName.get(labourId) ?? last?.labour_name ?? ev[0]?.labour_name ?? 'Deleted worker',
      siteId: s.casual ? null : s.site_id, place: placeOf(s, siteName), shifts: Number(s.shifts), wage: Number(s.wage), stage: s.stage, notes: s.notes,
    };
  };

  const out: SheetLine[] = [];
  const current = new Set<string>();
  for (const r of rows) {
    const key = keyOf(r);
    // Two rows for one worker and day shouldn't happen; if they do, show both.
    const dup = current.has(key);
    current.add(key);
    const l = line(key, r.date, r.labour_id, { site_id: r.site_id, site_name: null, casual: r.is_casual_work, shifts: r.shift_count, wage: r.wage_for_day, notes: r.notes, stage: r.work_stage_name }, false);
    out.push(dup ? { ...l, key: `${key}|${r.id}` } : l);
  }
  for (const [key, ev] of events) {
    const last = ev[ev.length - 1];
    if (!current.has(key) && last.action === 'removed' && last.before) out.push(line(key, last.date, last.labour_id, last.before, true));
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}

export type SheetFilter = 'all' | 'owner' | 'supervisor' | 'changed' | 'removed';
const ownerSide = (h: HistoryRow) => h.changed_by_role === 'Owner' || h.changed_by_role === 'Contractor';

/** "Owner" and "Supervisor" mean they marked it or changed it. */
export function filterSheet(lines: SheetLine[], filter: SheetFilter, siteId: string | null): SheetLine[] {
  return lines.filter((l) => {
    if (siteId && l.siteId !== siteId) return false;
    switch (filter) {
      case 'owner': return l.events.some(ownerSide);
      case 'supervisor': return l.events.some((e) => e.changed_by_role === 'Supervisor');
      case 'changed': return !!l.updated && !l.removed;
      case 'removed': return l.removed;
      default: return true;
    }
  });
}

export function sheetTotals(lines: SheetLine[]) {
  const live = lines.filter((l) => !l.removed);
  return { entries: live.length, shifts: live.reduce((n, l) => n + l.shifts, 0), wages: live.reduce((n, l) => n + l.wage, 0),
    changed: live.filter((l) => l.updated).length, removed: lines.length - live.length };
}

export const whoLabel = (h: HistoryRow) =>
  h.changed_by_role === 'System' ? h.changed_by_name ?? 'System' : `${h.changed_by_name ?? 'Someone'} (${h.changed_by_role})`;

/** The time alone when it was done on the attendance day itself, otherwise with the date. */
export function whenLabel(iso: string, day?: string): string {
  const t = parseISO(iso);
  return format(t, day && isSameDay(t, parseISO(day)) ? 'h:mm a' : 'd MMM, h:mm a');
}

export const fmtShift = (n: number) => `${n} ${n === 1 ? 'shift' : 'shifts'}`;

/** What one change did, in words. */
export function describeEvent(h: HistoryRow, siteName: Map<string, string>): string[] {
  const { before: b, after: a } = h;
  const whole = (s: Snapshot) => [`${placeOf(s, siteName)} · ${fmtShift(Number(s.shifts))} · ${formatINR(Number(s.wage))}`, ...(s.stage ? [`Stage: ${s.stage}`] : []), ...(s.notes ? [`Note: ${s.notes}`] : [])];
  if (!b || !a) return a ? whole(a) : b ? whole(b) : [];
  const out: string[] = [];
  const pair = (label: string, x: string, y: string) => { if (x !== y) out.push(`${label}: ${x} → ${y}`); };
  if (b.site_id !== a.site_id || b.casual !== a.casual) pair('Project', placeOf(b, siteName), placeOf(a, siteName));
  pair('Shifts', String(Number(b.shifts)), String(Number(a.shifts)));
  pair('Wage', formatINR(Number(b.wage)), formatINR(Number(a.wage)));
  pair('Stage', b.stage ?? 'none', a.stage ?? 'none');
  pair('Note', b.notes ?? 'none', a.notes ?? 'none');
  return out.length ? out : ['Small correction'];
}

/** The location check-in from the same person's save for that project and day, closest in time. */
export function checkinFor(h: HistoryRow, checkins: CheckinRow[]): CheckinRow | null {
  const site = h.after?.site_id;
  if (!site || !h.changed_by) return null;
  const gap = (c: CheckinRow) => Math.abs(parseISO(c.marked_at).getTime() - parseISO(h.changed_at).getTime());
  return checkins.filter((c) => c.site_id === site && c.date === h.date && c.marked_by === h.changed_by).sort((x, y) => gap(x) - gap(y))[0] ?? null;
}

export type Period = 'day' | 'week' | 'month';
const iso = (d: Date) => format(d, 'yyyy-MM-dd');
export function periodRange(period: Period, at: Date): { from: string; to: string; label: string } {
  if (period === 'day') return { from: iso(at), to: iso(at), label: format(at, 'EEE d MMM yyyy') };
  if (period === 'month') return { from: iso(startOfMonth(at)), to: iso(endOfMonth(at)), label: format(at, 'MMMM yyyy') };
  const a = startOfWeek(at, { weekStartsOn: 1 });
  const b = endOfWeek(at, { weekStartsOn: 1 });
  return { from: iso(a), to: iso(b), label: `${format(a, 'd MMM')} – ${format(b, 'd MMM yyyy')}` };
}
export const movePeriod = (period: Period, at: Date, by: 1 | -1) => (period === 'day' ? addDays(at, by) : period === 'week' ? addWeeks(at, by) : addMonths(at, by));

/** The sheet as a PDF page, oldest day first like a paper register. */
export function sheetHtml(lines: SheetLine[], ctx: { business: BusinessInput; periodLabel: string; scope: string }): string {
  const biz = asBusiness(ctx.business);
  const t = sheetTotals(lines);
  const who = (h: HistoryRow | null, day: string, none: string) => (h ? `${esc(whoLabel(h))}<br><span class="sub">${esc(whenLabel(h.changed_at, day))}</span>` : `<span class="sub">${none}</span>`);
  const rows = [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)).map((l) => `
    <tr><td>${esc(format(parseISO(l.date), 'd MMM'))}</td><td>${esc(l.name)}</td><td>${esc(l.place)}</td>
    <td class="r">${l.removed ? 'Removed' : esc(l.shifts)}</td><td class="r">${l.removed ? '—' : esc(formatINR(l.wage))}</td>
    <td>${who(l.marked, l.date, 'Not recorded')}</td><td>${who(l.updated, l.date, '—')}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Attendance sheet</title><style>${pdfBaseCss}
  td { font-size: 9pt; vertical-align: top; }
  </style></head><body>
  ${businessHeaderHtml(biz, { title: 'Attendance sheet', lines: [['Period', ctx.periodLabel], ['Showing', ctx.scope]] })}
  <p>${esc(t.entries)} entries · ${esc(fmtShift(t.shifts))} · ${esc(formatINR(t.wages))}${t.changed ? ` · ${esc(t.changed)} changed` : ''}${t.removed ? ` · ${esc(t.removed)} removed` : ''}</p>
  <table><tr><th>Date</th><th>Worker</th><th>Project</th><th class="r">Shifts</th><th class="r">Wage</th><th>Marked by</th><th>Last change</th></tr>${rows || '<tr><td colspan="7" class="sub">No attendance</td></tr>'}</table>
  ${businessFooterHtml(biz)}
  </body></html>`;
}
