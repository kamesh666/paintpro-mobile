/**
 * Attendance register logic, pure so it can be tested and matched to the web
 * (AttendanceView.tsx). Same rules as the web:
 * - one attendance row per painter per date; each painter's row carries its own site and
 *   work stage (site_stages, saved as stage_id), chosen per painter like the web's register
 * - wage_for_day = round(daily_wage × shift_count), unless edited by hand
 * - casual work has no site (site_id = null, is_casual_work = true)
 */
import type { Database } from '@shared/types/database';

export type AttendanceRow = Database['public']['Tables']['attendance']['Row'];
export type LabourRow = Database['public']['Tables']['labours']['Row'];
export type CrewRow = Database['public']['Tables']['crew_assignments']['Row'];

export type Shift = 0 | 0.5 | 1 | 1.5 | 2;
export const SHIFT_OPTIONS: { value: Shift; label: string; spoken: string }[] = [
  { value: 0, label: '✕', spoken: 'absent' },
  { value: 0.5, label: '½', spoken: 'half shift' },
  { value: 1, label: '1', spoken: '1 shift' },
  { value: 1.5, label: '1½', spoken: '1 and a half shifts' },
  { value: 2, label: '2', spoken: '2 shifts' },
];

/** The default place for painters marked from now on: a site id, or casual work. */
export type Target = { kind: 'site'; siteId: string } | { kind: 'casual' };

export type Draft = {
  labourId: string;
  shift: Shift;
  /** Marked absent on purpose. Shift 0 without this means nobody has marked them yet. */
  absent: boolean;
  /** `absent` as last saved, to tell when it changed. */
  savedAbsent: boolean;
  siteId: string | null; // null = casual
  stageId: string | null; // site_stages.id; null = general work
  wage: number;
  customWage: boolean;
  notes: string;
  /** Saved row for this painter on this date, if any (any site). */
  saved: AttendanceRow | null;
};

export type Drafts = Record<string, Draft>;

export const calcWage = (dailyWage: number, shift: number) => (shift <= 0 ? 0 : Math.round(dailyWage * shift));
const targetSite = (t: Target) => (t.kind === 'site' ? t.siteId : null);
const asShift = (n: number): Shift => (SHIFT_OPTIONS.some((o) => o.value === n) ? (n as Shift) : 1);

export function activePainters(labours: LabourRow[]): LabourRow[] {
  return labours.filter((l) => l.is_active && !l.is_deleted).sort((a, b) => a.name.localeCompare(b.name));
}

/** Drafts for every active painter from what is saved for the date. A saved row wins over an absence noted on this phone. */
export function buildDrafts(labours: LabourRow[], savedForDate: AttendanceRow[], target: Target, absentIds: readonly string[] = []): Drafts {
  const away = new Set(absentIds);
  const byLabour = new Map(savedForDate.map((a) => [a.labour_id, a]));
  const out: Drafts = {};
  for (const l of activePainters(labours)) {
    const s = byLabour.get(l.id) ?? null;
    out[l.id] = s
      ? {
          labourId: l.id, shift: asShift(s.shift_count), absent: s.shift_count <= 0, savedAbsent: s.shift_count <= 0, siteId: s.is_casual_work ? null : s.site_id,
          stageId: s.is_casual_work ? null : s.stage_id,
          wage: s.wage_for_day, customWage: s.wage_for_day !== calcWage(l.daily_wage, s.shift_count),
          notes: s.notes ?? '', saved: s,
        }
      : { labourId: l.id, shift: 0, absent: away.has(l.id), savedAbsent: away.has(l.id), siteId: targetSite(target), stageId: null, wage: 0, customWage: false, notes: '', saved: null };
  }
  return out;
}

/** Shift only: the painter keeps the site and stage on their row (pick those per painter). */
export function setShift(drafts: Drafts, labour: LabourRow, shift: Shift): Drafts {
  const d = drafts[labour.id];
  if (!d) return drafts;
  // Same as the web: a hand-edited wage survives a shift change, and is cleared by Absent.
  const keepCustom = d.customWage && shift > 0;
  return {
    ...drafts,
    [labour.id]: { ...d, shift, absent: shift === 0, wage: keepCustom ? d.wage : calcWage(labour.daily_wage, shift), customWage: keepCustom },
  };
}

/** Nobody has said yet whether this painter came. */
export const isUnmarked = (d: Draft) => d.shift === 0 && !d.absent;

/** Take a mark off again (tapped ✕ by mistake). */
export function clearMark(drafts: Drafts, labourId: string): Drafts {
  const d = drafts[labourId];
  return d ? { ...drafts, [labourId]: { ...d, shift: 0, absent: false, wage: 0, customWage: false } } : drafts;
}

/** Give everyone not marked yet the same shift. Marked and absent painters are left alone. */
export function markRest(drafts: Drafts, labours: LabourRow[], shift: Shift): { drafts: Drafts; marked: number } {
  let next = drafts;
  let marked = 0;
  for (const l of labours) {
    const d = drafts[l.id];
    if (!d || !isUnmarked(d)) continue;
    next = setShift(next, l, shift);
    marked += 1;
  }
  return { drafts: next, marked };
}

/** Undo markRest, except for painters changed since. */
export function undoMarkRest(now: Drafts, before: Drafts, after: Drafts): Drafts {
  const next = { ...now };
  for (const id of Object.keys(now)) if (before[id] && after[id] !== before[id] && now[id] === after[id]) next[id] = before[id];
  return next;
}

/** Painter's site (null = casual work). The stage belongs to a site, so it resets (web: handleSiteChange). */
export function setSite(drafts: Drafts, labourId: string, siteId: string | null): Drafts {
  const d = drafts[labourId];
  if (!d || d.siteId === siteId) return drafts;
  return { ...drafts, [labourId]: { ...d, siteId, stageId: null } };
}

export function setStage(drafts: Drafts, labourId: string, stageId: string | null): Drafts {
  const d = drafts[labourId];
  return d && d.siteId !== null ? { ...drafts, [labourId]: { ...d, stageId } } : drafts;
}

/** Changing the default site moves only painters not yet marked and with nothing saved. */
export function setDefaultPlace(drafts: Drafts, target: Target): Drafts {
  const site = targetSite(target);
  let next = drafts;
  for (const d of Object.values(drafts)) {
    if (d.shift === 0 && !d.saved && d.siteId !== site) next = { ...next, [d.labourId]: { ...d, siteId: site, stageId: null } };
  }
  return next;
}

export function setCustomWage(drafts: Drafts, labourId: string, wage: number | null, dailyWage: number): Drafts {
  const d = drafts[labourId];
  if (!d) return drafts;
  if (wage === null || !Number.isFinite(wage) || wage < 0) {
    return { ...drafts, [labourId]: { ...d, wage: calcWage(dailyWage, d.shift), customWage: false } };
  }
  return { ...drafts, [labourId]: { ...d, wage: Math.round(wage), customWage: Math.round(wage) !== calcWage(dailyWage, d.shift) } };
}

export function setNotes(drafts: Drafts, labourId: string, notes: string): Drafts {
  const d = drafts[labourId];
  return d ? { ...drafts, [labourId]: { ...d, notes } } : drafts;
}

/**
 * Copy shifts and sites from other rows (yesterday's attendance, or the crew plan).
 * Painters already marked today are left alone; rows for sites this user can't mark are skipped.
 */
export function copyInto(
  drafts: Drafts,
  labours: LabourRow[],
  source: { labour_id: string; shift_count: number; site_id: string | null; is_casual_work?: boolean; stage_id?: string | null }[],
  allowedSites: Set<string>,
): { drafts: Drafts; copied: number } {
  const byId = new Map(labours.map((l) => [l.id, l]));
  let next = drafts;
  let copied = 0;
  for (const s of source) {
    const site = s.is_casual_work ? null : s.site_id;
    if (site !== null && !allowedSites.has(site)) continue;
    const l = byId.get(s.labour_id);
    const d = next[s.labour_id];
    if (!l || !d || !isUnmarked(d) || s.shift_count <= 0) continue;
    next = setShift(next, l, asShift(s.shift_count));
    next = setSite(next, l.id, site);
    if (site !== null && s.stage_id) next = setStage(next, l.id, s.stage_id);
    copied += 1;
  }
  return { drafts: next, copied };
}

/** The whole day, every site (web shows the same). */
export function summary(drafts: Drafts) {
  let present = 0, shifts = 0, wages = 0, unmarked = 0;
  const places = new Set<string>();
  for (const d of Object.values(drafts)) {
    if (isUnmarked(d)) unmarked += 1;
    if (d.shift <= 0) continue;
    present += 1;
    shifts += d.shift;
    wages += d.wage;
    places.add(d.siteId ?? 'casual');
  }
  return { present, shifts, wages, places: places.size, unmarked };
}

export type AttendanceUpsert = Omit<AttendanceRow, 'created_at'>;

export type SaveOp =
  | { op: 'upsert'; row: AttendanceUpsert }
  | { op: 'delete'; id: string; labourId: string };

/**
 * What to write: rows that changed. Reuses the saved row's id, so the web and
 * the phone keep a single row per painter per day.
 */
export function diffForSave(
  drafts: Drafts,
  date: string,
  ctx: { orgId: string; ownerUserId: string; newId: () => string },
): SaveOp[] {
  const ops: SaveOp[] = [];
  for (const d of Object.values(drafts)) {
    const s = d.saved;
    if (d.shift === 0) {
      if (s) ops.push({ op: 'delete', id: s.id, labourId: d.labourId });
      continue;
    }
    const casual = d.siteId === null;
    const notes = d.notes.trim() || null;
    const stageId = casual ? null : d.stageId;
    const sameSite = s && (s.is_casual_work ? null : s.site_id) === d.siteId;
    const unchanged = s && sameSite && s.shift_count === d.shift && s.wage_for_day === d.wage && (s.notes ?? null) === notes
      && (s.stage_id ?? null) === stageId;
    if (unchanged) continue;
    ops.push({
      op: 'upsert',
      row: {
        id: s?.id ?? ctx.newId(),
        org_id: ctx.orgId,
        user_id: s?.user_id ?? ctx.ownerUserId,
        labour_id: d.labourId,
        date,
        site_id: casual ? null : d.siteId,
        shift_count: d.shift,
        wage_for_day: d.wage,
        is_casual_work: casual,
        notes,
        stage_id: stageId,
        // Trade-plan stage (set on the web): keep it only if the painter stays on the same site.
        work_stage_id: sameSite ? s!.work_stage_id : null,
        work_stage_name: sameSite ? s!.work_stage_name : null,
      },
    });
  }
  return ops;
}

/** Apply save ops to a cached list for the date (optimistic update). */
export function applyOps(saved: AttendanceRow[], ops: SaveOp[], now: string): AttendanceRow[] {
  const byId = new Map(saved.map((r) => [r.id, r]));
  for (const o of ops) {
    if (o.op === 'delete') byId.delete(o.id);
    else byId.set(o.row.id, { created_at: byId.get(o.row.id)?.created_at ?? now, ...o.row });
  }
  return [...byId.values()];
}

/** Painters to remember as absent for the day. */
export const absentIdsOf = (drafts: Drafts) => Object.values(drafts).filter((d) => d.absent).map((d) => d.labourId);

export const isDirty = (drafts: Drafts, date: string) =>
  Object.values(drafts).some((d) => d.absent !== d.savedAbsent)
  || diffForSave(drafts, date, { orgId: 'x', ownerUserId: 'x', newId: () => 'x' }).length > 0;
