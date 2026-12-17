/**
 * Notifications, worked out from data already on the phone (no server):
 * attendance not marked, today's summary, weekly pay due, pay left from last week,
 * project budgets, and entries that haven't synced. Pure, so the bell list and the
 * phone reminders say the same thing and both are tested.
 */
import { format } from 'date-fns';
import type { Href } from 'expo-router';
import type { WeeklyPayrollOverviewSummary } from '@shared/types/payroll';
import type { AttendanceRow } from '@/features/attendance/register';
import { awayCheckins, timeLabel, type CheckinRow } from '@/features/attendance/checkins';
import { fmtDistance } from '@/features/sites/location';

export type AlertKind = 'attendance' | 'summary' | 'pay' | 'arrears' | 'budget' | 'sync' | 'location';
export type AppAlert = {
  /** Stable per day/week/site, so "read" survives a refresh and a new day brings a new alert. */
  id: string;
  kind: AlertKind;
  tone: 'warn' | 'bad' | 'acc' | 'ok';
  title: string;
  body: string;
  href: Href;
};

export type AlertInput = {
  now: Date;
  sites: { id: string; site_name: string; status: string; site_type: string }[];
  attendance: AttendanceRow[];
  /** Contract projects' budget used, by site id. */
  budgetUsed: Map<string, number>;
  seesMoney: boolean;
  thisWeek: WeeklyPayrollOverviewSummary | null;
  lastWeek: WeeklyPayrollOverviewSummary | null;
  sync: { pending: number; failed: number; lastSyncedAt: number | null };
  /** Where attendance was marked from (contractor only), and who's looking, so your own aren't flagged. */
  checkins?: CheckinRow[];
  myId?: string;
};

/** Attendance reminders start at 10 AM: before that, nobody expects it marked. */
export const ATTENDANCE_FROM_HOUR = 10;

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const shifts = (n: number) => `${Number.isInteger(n) ? n : Math.round(n * 10) / 10} ${n === 1 ? 'shift' : 'shifts'}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (names: string[]) => (names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`);

export function todaySummary(attendance: AttendanceRow[], sites: AlertInput['sites'], date: string) {
  const today = attendance.filter((a) => a.date === date && Number(a.shift_count) > 0);
  const name = new Map(sites.map((s) => [s.id, s.site_name]));
  const bySite = new Map<string, Set<string>>();
  for (const a of today) {
    const key = a.is_casual_work || !a.site_id ? 'Casual' : name.get(a.site_id) ?? 'Other';
    bySite.set(key, (bySite.get(key) ?? new Set()).add(a.labour_id));
  }
  return {
    workers: new Set(today.map((a) => a.labour_id)).size,
    shifts: today.reduce((s, a) => s + Number(a.shift_count), 0),
    wages: today.reduce((s, a) => s + Number(a.wage_for_day || 0), 0),
    sites: [...bySite.entries()].map(([site, w]) => ({ site, workers: w.size })).sort((a, b) => b.workers - a.workers),
  };
}

/** Ongoing sites with nobody marked today. */
export function unmarkedSites(attendance: AttendanceRow[], sites: AlertInput['sites'], date: string) {
  const marked = new Set(attendance.filter((a) => a.date === date && a.site_id).map((a) => a.site_id));
  return sites.filter((s) => s.status === 'Ongoing' && !marked.has(s.id));
}

export function buildAlerts(i: AlertInput): AppAlert[] {
  const date = format(i.now, 'yyyy-MM-dd');
  const out: AppAlert[] = [];

  // Sync first: unsent entries can make every other figure wrong.
  if (i.sync.failed > 0) {
    out.push({ id: 'sync-failed', kind: 'sync', tone: 'bad', title: `${plural(i.sync.failed, 'entry', 'entries')} couldn't be sent`,
      body: 'Open Settings to retry or see why. Figures may be missing them until then.', href: '/more/settings' });
  } else if (i.sync.pending > 0 && i.sync.lastSyncedAt && i.now.getTime() - i.sync.lastSyncedAt > 24 * 3600_000) {
    out.push({ id: `sync-stale-${date}`, kind: 'sync', tone: 'warn', title: `${plural(i.sync.pending, 'entry', 'entries')} waiting to send`,
      body: 'Not synced for over a day. Connect to the internet so the web and other phones see them.', href: '/more/settings' });
  }

  // Attendance marked away from the site (contractor): one alert each, today and yesterday.
  if (i.checkins?.length) {
    const yday = format(new Date(i.now.getTime() - 86_400_000), 'yyyy-MM-dd');
    const name = new Map(i.sites.map((s) => [s.id, s.site_name]));
    for (const c of awayCheckins(i.checkins, date, yday, i.myId ?? '')) {
      out.push({ id: `away-${c.id}`, kind: 'location', tone: 'bad',
        title: `${c.marked_by_name ?? 'Someone'} marked ${name.get(c.site_id) ?? 'a site'} ${fmtDistance(c.distance_m ?? 0)} away`,
        body: `${c.date === date ? 'Today' : 'Yesterday'} ${timeLabel(c.marked_at)} · ${plural(c.painters, 'painter')}${c.accuracy_m != null ? ` · GPS ±${Math.round(c.accuracy_m)} m` : ''}. Tap to see both places on the map.`,
        href: { pathname: '/more/checkins', params: { id: c.id } } });
    }
  }

  // 1. Attendance not marked
  const missing = unmarkedSites(i.attendance, i.sites, date);
  if (i.now.getHours() >= ATTENDANCE_FROM_HOUR && missing.length > 0) {
    out.push({ id: `attendance-${date}`, kind: 'attendance', tone: 'warn',
      title: missing.length === 1 ? `Attendance not marked at ${missing[0].site_name}` : `Attendance not marked at ${plural(missing.length, 'site')}`,
      body: missing.length === 1 ? 'Mark today’s shifts so wages and project costs stay right.' : list(missing.map((s) => s.site_name)),
      href: '/attendance' });
  }

  // 2. Today's summary
  const t = todaySummary(i.attendance, i.sites, date);
  if (t.workers > 0) {
    out.push({ id: `summary-${date}`, kind: 'summary', tone: 'acc',
      title: `Today: ${plural(t.workers, 'worker')} · ${shifts(t.shifts)}${i.seesMoney ? ` · ${rupees(t.wages)}` : ''}`,
      body: t.sites.map((s) => `${s.site} ${s.workers}`).join(' · '), href: '/today' });
  }

  if (i.seesMoney) {
    // 4. This week's pay, from Saturday
    const day = i.now.getDay();
    const w = i.thisWeek;
    if (w && (day === 6 || day === 0) && w.totalRemainingPending > 0) {
      out.push({ id: `pay-${w.weekStartDate}`, kind: 'pay', tone: 'warn', title: `Pay due this week: ${rupees(w.totalRemainingPending)}`,
        body: `${plural(w.pendingCount, 'worker')} to pay for ${w.weekLabel}.${w.totalDisbursed > 0 ? ` ${rupees(w.totalDisbursed)} already paid.` : ''}`, href: '/pay' });
    }
    // 5. Left unpaid from last week
    const l = i.lastWeek;
    if (l && l.totalRemainingPending > 0) {
      out.push({ id: `arrears-${l.weekStartDate}`, kind: 'arrears', tone: 'bad', title: `${rupees(l.totalRemainingPending)} still owed from last week`,
        body: `${plural(l.pendingCount, 'worker')} not fully paid for ${l.weekLabel}. It carries into this week’s pay.`, href: '/pay' });
    }
    // 7. Budgets
    for (const s of i.sites) {
      if (s.status !== 'Ongoing' || s.site_type === 'Labour-Based') continue;
      const used = i.budgetUsed.get(s.id) ?? 0;
      if (used < 85) continue;
      const over = used >= 100;
      out.push({ id: `budget-${s.id}-${over ? 100 : 85}`, kind: 'budget', tone: over ? 'bad' : 'warn',
        title: over ? `${s.site_name} is over budget` : `${s.site_name} has used ${used}% of its budget`,
        body: over ? `Spending is at ${used}% of the contract value.` : 'Check costs before the margin runs out.',
        href: { pathname: '/sites/[id]', params: { id: s.id } } });
    }
  }
  return out;
}
