/**
 * Attendance register logic, pure so it can be tested and matched to the web
 * (AttendanceView.tsx). Same rules as the web:
 * - one attendance row per painter per date; the row carries its site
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

/** Where the register is pointed: a site id, or casual work. */
export type Target = { kind: 'site'; siteId: string } | { kind: 'casual' };

export type Draft = {
  labourId: string;
  shift: Shift;
  siteId: string | null; // null = casual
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

/** Drafts for every active painter from what is saved for the date. */
export function buildDrafts(labours: LabourRow[], savedForDate: AttendanceRow[], target: Target): Drafts {
  const byLabour = new Map(savedForDate.map((a) => [a.labour_id, a]));
  const out: Drafts = {};
  for (const l of activePainters(labours)) {
    const s = byLabour.get(l.id) ?? null;
    out[l.id] = s
      ? {
          labourId: l.id, shift: asShift(s.shift_count), siteId: s.is_casual_work ? null : s.site_id,
          wage: s.wage_for_day, customWage: s.wage_for_day !== calcWage(l.daily_wage, s.shift_count),
          notes: s.notes ?? '', saved: s,
        }
      : { labourId: l.id, shift: 0, siteId: targetSite(target), wage: 0, customWage: false, notes: '', saved: null };
  }
  return out;
}

/** Marking a painter here moves them to the register's site (one row per painter per day). */
export function setShift(drafts: Drafts, labour: LabourRow, shift: Shift, target: Target): Drafts {
  const d = drafts[labour.id];
  if (!d) return drafts;
  // Same as the web: a hand-edited wage survives a shift change, and is cleared by Absent.
  const keepCustom = d.customWage && shift > 0;
  return {
    ...drafts,
    [labour.id]: {
      ...d,
      shift,
      siteId: shift > 0 ? targetSite(target) : d.siteId,
      wage: keepCustom ? d.wage : calcWage(labour.daily_wage, shift),
      customWage: keepCustom,
    },
  };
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

/** Is this painter shown as working at the register's site/casual? */
export function isHere(d: Draft, target: Target): boolean {
  return d.shift > 0 && d.siteId === targetSite(target);
}

/** Marked today, but somewhere else. */
export function isElsewhere(d: Draft, target: Target): boolean {
  return d.shift > 0 && d.siteId !== targetSite(target);
}

/**
 * Copy shifts from other rows (yesterday's attendance, or the crew plan) for
 * the register's site only. Painters already marked elsewhere today are left alone.
 */
export function copyInto(
  drafts: Drafts,
  labours: LabourRow[],
  source: { labour_id: string; shift_count: number; site_id: string | null; is_casual_work?: boolean }[],
  target: Target,
): { drafts: Drafts; copied: number } {
  const want = targetSite(target);
  const byId = new Map(labours.map((l) => [l.id, l]));
  let next = drafts;
  let copied = 0;
  for (const s of source) {
    const site = s.is_casual_work ? null : s.site_id;
    if (site !== want) continue;
    const l = byId.get(s.labour_id);
    const d = next[s.labour_id];
    if (!l || !d || isElsewhere(d, target)) continue;
    next = setShift(next, l, asShift(s.shift_count), target);
    copied += 1;
  }
  return { drafts: next, copied };
}

export function summary(drafts: Drafts, target: Target) {
  let present = 0, shifts = 0, wages = 0;
  for (const d of Object.values(drafts)) {
    if (!isHere(d, target)) continue;
    present += 1;
    shifts += d.shift;
    wages += d.wage;
  }
  return { present, shifts, wages };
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
    const sameSite = s && (s.is_casual_work ? null : s.site_id) === d.siteId;
    const unchanged = s && sameSite && s.shift_count === d.shift && s.wage_for_day === d.wage && (s.notes ?? null) === notes;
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
        // A stage belongs to a site: keep it only if the painter stays on the same site.
        stage_id: sameSite ? s!.stage_id : null,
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

export const isDirty = (drafts: Drafts, date: string) =>
  diffForSave(drafts, date, { orgId: 'x', ownerUserId: 'x', newId: () => 'x' }).length > 0;
