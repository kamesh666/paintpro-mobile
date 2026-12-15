/**
 * Crew plan grid. Storage follows the web (crewPlanService): one row per
 * painter + site + day. The phone edits a cell as "one site per painter per
 * day": choosing a site replaces whatever else that painter had that day.
 */
import { addDays, format } from 'date-fns';
import type { CrewRow, LabourRow } from '@/features/attendance/register';

export const weekDates = (monday: Date) => Array.from({ length: 7 }, (_, i) => format(addDays(monday, i), 'yyyy-MM-dd'));

/** Stable site colours from the canvas legend, then the other module chips. */
export const SITE_COLOURS = ['#4F84B8', '#4C9A97', '#D6A03A', '#6A6FC4', '#9C5A96', '#56627D', '#B3362B', '#2D7340'];

export function siteColours(siteIds: string[]): Map<string, string> {
  return new Map([...siteIds].sort().map((id, i) => [id, SITE_COLOURS[i % SITE_COLOURS.length]]));
}

/** First letter of a site name, made unique (K, L, V; KU/KA if two start with K). */
export function siteLetters(sites: { id: string; site_name: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const s of sites) {
    const clean = s.site_name.replace(/[^A-Za-z]/g, '').toUpperCase() || 'S';
    let l = clean[0];
    for (let i = 1; used.has(l) && i < clean.length; i++) l = clean[0] + clean[i];
    used.add(l);
    out.set(s.id, l);
  }
  return out;
}

export type Cell = { siteId: string; shift: number; rows: CrewRow[] } | null;

export function buildGrid(rows: CrewRow[], labourIds: string[], dates: string[]): Map<string, Cell[]> {
  const grid = new Map<string, Cell[]>();
  for (const id of labourIds) {
    grid.set(id, dates.map((d) => {
      const mine = rows.filter((r) => r.labour_id === id && r.date === d);
      if (mine.length === 0) return null;
      // If the web put a painter on two sites, show the bigger shift.
      const top = [...mine].sort((a, b) => b.shift_count - a.shift_count)[0];
      return { siteId: top.site_id, shift: top.shift_count, rows: mine };
    }));
  }
  return grid;
}

export type CrewOp = { op: 'upsert'; row: Omit<CrewRow, 'created_at' | 'updated_at'> } | { op: 'delete'; id: string; date: string };

export function setCellOps(
  current: CrewRow[], labourId: string, date: string, choice: { siteId: string; shift: number } | null,
  ctx: { orgId: string; ownerUserId: string; newId: () => string },
): CrewOp[] {
  const mine = current.filter((r) => r.labour_id === labourId && r.date === date);
  const ops: CrewOp[] = [];
  const keep = choice ? mine.find((r) => r.site_id === choice.siteId) : undefined;
  for (const r of mine) if (r !== keep) ops.push({ op: 'delete', id: r.id, date });
  if (choice) {
    if (!keep || keep.shift_count !== choice.shift) {
      ops.push({ op: 'upsert', row: {
        id: keep?.id ?? ctx.newId(), org_id: ctx.orgId, user_id: keep?.user_id ?? ctx.ownerUserId,
        labour_id: labourId, site_id: choice.siteId, date, shift_count: choice.shift, notes: keep?.notes ?? null,
      } });
    }
  }
  return ops;
}

/** Copy last week onto this week, same weekday. Cells already planned are kept (web default). */
export function copyWeekOps(
  fromRows: CrewRow[], fromDates: string[], toRows: CrewRow[], toDates: string[], activeIds: Set<string>,
  ctx: { orgId: string; ownerUserId: string; newId: () => string },
): CrewOp[] {
  const ops: CrewOp[] = [];
  fromDates.forEach((from, i) => {
    const to = toDates[i];
    for (const r of fromRows.filter((x) => x.date === from && activeIds.has(x.labour_id))) {
      if (toRows.some((x) => x.labour_id === r.labour_id && x.date === to)) continue;
      ops.push({ op: 'upsert', row: { id: ctx.newId(), org_id: ctx.orgId, user_id: ctx.ownerUserId, labour_id: r.labour_id,
        site_id: r.site_id, date: to, shift_count: r.shift_count, notes: r.notes } });
    }
  });
  return ops;
}

export function applyCrewOps(rows: CrewRow[], ops: CrewOp[], now: string): CrewRow[] {
  const m = new Map(rows.map((r) => [r.id, r]));
  for (const o of ops) {
    if (o.op === 'delete') m.delete(o.id);
    else m.set(o.row.id, { created_at: m.get(o.row.id)?.created_at ?? now, updated_at: now, ...o.row });
  }
  return [...m.values()];
}

export function totalsBySite(rows: CrewRow[], dates: string[], activeIds: Set<string>) {
  const inWeek = rows.filter((r) => dates.includes(r.date) && activeIds.has(r.labour_id));
  const by = new Map<string, number>();
  for (const r of inWeek) by.set(r.site_id, (by.get(r.site_id) ?? 0) + Number(r.shift_count));
  return { total: inWeek.reduce((s, r) => s + Number(r.shift_count), 0), by };
}

export const activeLabourIds = (labours: LabourRow[]) => new Set(labours.filter((l) => l.is_active && !l.is_deleted).map((l) => l.id));

/** One project's crew for some days: painter → the days they're planned on that project. */
export function projectCrew(rows: CrewRow[], siteId: string, dates: string[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    if (r.site_id !== siteId || !dates.includes(r.date)) continue;
    out.set(r.labour_id, (out.get(r.labour_id) ?? new Set()).add(r.date));
  }
  return out;
}

/**
 * Put a painter on (or take them off) one project for the given days.
 * Putting them on replaces another project that day, same as the crew plan grid.
 */
export function projectDaysOps(
  current: CrewRow[], labourId: string, siteId: string, dates: string[], on: boolean,
  ctx: { orgId: string; ownerUserId: string; newId: () => string },
): CrewOp[] {
  return dates.flatMap((d) => {
    const mine = current.filter((r) => r.labour_id === labourId && r.date === d);
    const here = mine.find((r) => r.site_id === siteId);
    if (on) return here && mine.length === 1 ? [] : setCellOps(current, labourId, d, { siteId, shift: here?.shift_count ?? 1 }, ctx);
    return here ? [{ op: 'delete' as const, id: here.id, date: d }] : [];
  });
}
