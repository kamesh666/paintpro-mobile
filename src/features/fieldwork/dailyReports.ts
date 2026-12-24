/**
 * Daily reports, in the web app's `daily_reports` table (PaintPro-Web, migration m9_quality):
 * one per site per day — saving again that day updates it, from the phone or the web.
 * Work done is one text block there; the phone shows and edits it as lines.
 */
import { format, parseISO } from 'date-fns';
import type { Database } from '@shared/types/database';
import type { DailyReport } from './localLog';

export type DailyReportRow = Database['public']['Tables']['daily_reports']['Row'];
export type Weather = 'Sunny' | 'Cloudy' | 'Rain' | 'Heavy rain';
export const WEATHERS: Weather[] = ['Sunny', 'Cloudy', 'Rain', 'Heavy rain'];

/** Phone-only reports used sun / cloud / rain. */
const OLD_WEATHER: Record<string, Weather> = { sun: 'Sunny', cloud: 'Cloudy', rain: 'Rain' };
export const asWeather = (w: string | null | undefined): Weather | null =>
  w == null ? null : (WEATHERS as string[]).includes(w) ? (w as Weather) : OLD_WEATHER[w] ?? null;

/** Same site and day, same report (the database's unique key). */
export const dayKey = (siteId: string, date: string) => `${siteId}|${date}`;
/** Id for a new report; once saved, the stored id is kept (the web makes its own ids). */
export const newReportId = (siteId: string, date: string) => `dr_${siteId}_${date}`;

export const linesOf = (r: Pick<DailyReportRow, 'work_done'>): string[] =>
  (r.work_done ?? '').split('\n').map((l) => l.replace(/^\s*[•\-*]\s*/, '').trim()).filter(Boolean);

export type ReportInput = { siteId: string; date: string; weather: Weather | null; present: number | null; lines: string[]; issues: string };
type Who = { orgId: string; userId: string; name: string | null };

/**
 * What goes to the database. Leaves out photo_paths (photos added on the web stay),
 * project_id (a trigger fills it) and created_by (kept from the first save).
 */
export function toPayload(r: ReportInput, who: Who, existing?: Pick<DailyReportRow, 'id'> | null) {
  const lines = r.lines.map((l) => l.trim()).filter(Boolean);
  return {
    id: existing?.id ?? newReportId(r.siteId, r.date), org_id: who.orgId, site_id: r.siteId, date: r.date,
    weather: r.weather, work_done: lines.length ? lines.join('\n') : null,
    workers_present: r.present == null ? null : Math.max(0, Math.round(r.present)),
    issues: r.issues.trim() || null, created_by_name: who.name,
  };
}

/** The row as the phone shows it until the server copy comes back. */
export function toCached(r: ReportInput, who: Who, now: string, existing?: DailyReportRow | null): DailyReportRow {
  return {
    project_id: existing?.project_id ?? null, photo_paths: existing?.photo_paths ?? [],
    created_by: existing?.created_by ?? who.userId, created_at: existing?.created_at ?? now, updated_at: now,
    ...toPayload(r, who, existing),
  };
}

/** Reports saved only on the phone before: the newest one per site and day. */
export function localToUpload(local: DailyReport[]): ReportInput[] {
  const byDay = new Map<string, DailyReport>();
  for (const r of local) {
    if (!r.siteId || !r.date) continue;
    const k = dayKey(r.siteId, r.date);
    const had = byDay.get(k);
    if (!had || r.at > had.at) byDay.set(k, r);
  }
  return [...byDay.values()].map((r) => ({ siteId: r.siteId, date: r.date, weather: asWeather(r.weather), present: r.present, lines: r.lines, issues: r.issues }));
}

/** Newest day first; a save still waiting to send wins over the fetched copy of that day. */
export function mergeReports(fetched: DailyReportRow[], pending: DailyReportRow[]): DailyReportRow[] {
  const byDay = new Map(fetched.map((r) => [dayKey(r.site_id, r.date), r]));
  for (const p of pending) {
    const k = dayKey(p.site_id, p.date);
    const had = byDay.get(k);
    byDay.set(k, had ? { ...had, ...p, id: had.id, photo_paths: had.photo_paths, project_id: had.project_id, created_by: had.created_by, created_at: had.created_at } : p);
  }
  return [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at));
}

/** Plain text for WhatsApp: project, date, weather, crew, work done, issues. */
export function shareText(r: Pick<DailyReportRow, 'date' | 'weather' | 'workers_present' | 'work_done' | 'issues' | 'created_by_name'>, siteName: string, business?: string | null): string {
  const out = [`*Daily report · ${siteName}*`, format(parseISO(r.date), 'EEEE, d MMM yyyy'), ''];
  const w = asWeather(r.weather);
  if (w) out.push(`Weather: ${w}`);
  if (r.workers_present != null) out.push(`Workers present: ${r.workers_present}`);
  const lines = linesOf(r);
  if (lines.length) out.push('', '*Work done*', ...lines.map((l) => `• ${l}`));
  if (r.issues?.trim()) out.push('', '*Issues*', r.issues.trim());
  const by = [r.created_by_name, business].filter(Boolean).join(' · ');
  if (by) out.push('', `— ${by}`);
  return out.join('\n');
}
