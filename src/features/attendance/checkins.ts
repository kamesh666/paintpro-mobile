/**
 * Where attendance was marked from. Each save records one check-in per site: the marker's GPS
 * point, how far it was from the site pin, and the time. Marking is never blocked; check-ins
 * beyond the business's "away" distance become alerts for the contractor.
 */
import { format, parseISO } from 'date-fns';
import { distanceM, fmtDistance, type LatLng } from '@/features/sites/location';

export const DEFAULT_RADIUS_M = 200;
export const RADIUS_CHOICES = [100, 200, 300, 500, 1000] as const;

export type CheckinStatus = 'ok' | 'away' | 'no_gps' | 'no_pin';
export type CheckinRow = {
  id: string; org_id: string; site_id: string; date: string; marked_by: string; marked_by_name: string | null; painters: number;
  latitude: number | null; longitude: number | null; accuracy_m: number | null; distance_m: number | null; radius_m: number | null;
  status: CheckinStatus | string; gps_note: string | null; marked_at: string;
};

export type Reading = { ok: true; lat: number; lng: number; accuracy: number | null } | { ok: false; note: string };

/**
 * The check-in's location fields. Away means further than the radius even allowing for the GPS
 * error (a reading ±80 m that lands 250 m out isn't called away at 200 m: 250 − 80 < 200).
 */
export function judge(site: LatLng | null, reading: Reading, radiusM: number) {
  const point = reading.ok ? { latitude: round6(reading.lat), longitude: round6(reading.lng), accuracy_m: reading.accuracy != null ? Math.round(reading.accuracy) : null } : { latitude: null, longitude: null, accuracy_m: null };
  if (!reading.ok) return { ...point, distance_m: null, radius_m: radiusM, status: 'no_gps' as const, gps_note: reading.note };
  if (!site) return { ...point, distance_m: null, radius_m: radiusM, status: 'no_pin' as const, gps_note: null };
  const d = Math.round(distanceM(site, reading));
  const slack = Math.min(reading.accuracy ?? 0, 100);
  return { ...point, distance_m: d, radius_m: radiusM, status: (d - slack > radiusM ? 'away' : 'ok') as CheckinStatus, gps_note: null };
}
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Sites in one attendance save, with how many painters were marked at each (casual work has no site). */
export function sitesInSave(rows: { site_id: string | null; is_casual_work?: boolean; shift_count: number | string }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!r.site_id || r.is_casual_work || Number(r.shift_count) <= 0) continue;
    out.set(r.site_id, (out.get(r.site_id) ?? 0) + 1);
  }
  return out;
}

export const timeLabel = (iso: string) => format(parseISO(iso), 'h:mm a');
export function checkinLine(c: Pick<CheckinRow, 'status' | 'distance_m' | 'accuracy_m' | 'gps_note'>): string {
  if (c.status === 'no_gps') return `No location${c.gps_note ? ` · ${c.gps_note}` : ''}`;
  if (c.status === 'no_pin') return 'Site has no pin saved';
  const acc = c.accuracy_m != null ? ` · GPS ±${Math.round(c.accuracy_m)} m` : '';
  return c.status === 'away' ? `${fmtDistance(c.distance_m ?? 0)} from the site${acc}` : `At the site${c.distance_m != null ? ` (${fmtDistance(c.distance_m)})` : ''}${acc}`;
}

/** Check-ins for the contractor's alerts: away ones from today and yesterday, newest first. */
export function awayCheckins(rows: CheckinRow[], today: string, yesterday: string, myId: string): CheckinRow[] {
  return rows.filter((c) => c.status === 'away' && (c.date === today || c.date === yesterday) && c.marked_by !== myId)
    .sort((a, b) => b.marked_at.localeCompare(a.marked_at));
}
