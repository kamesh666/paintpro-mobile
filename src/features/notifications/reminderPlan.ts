/**
 * Phone reminders for the next 7 days, planned on the phone (no server).
 * Today's reminders use the figures known now; later days get general wording, because
 * the phone can't know tomorrow's attendance. Re-planned whenever the data changes.
 */
import { addDays, format, set, startOfDay } from 'date-fns';
import { todaySummary, unmarkedSites, type AlertInput } from './alerts';

export type ReminderPrefs = { enabled: boolean; attendance: boolean; summary: boolean; pay: boolean };
export const DEFAULT_PREFS: ReminderPrefs = { enabled: false, attendance: true, summary: true, pay: true };

export type PlannedReminder = { id: string; at: Date; title: string; body: string; url: string };

export const TIMES = { attendance: { hours: 11, minutes: 0 }, summary: { hours: 19, minutes: 0 }, pay: { hours: 18, minutes: 0 }, arrears: { hours: 9, minutes: 0 } };

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const shifts = (n: number) => `${Number.isInteger(n) ? n : Math.round(n * 10) / 10} ${n === 1 ? 'shift' : 'shifts'}`;

export function planReminders(i: AlertInput, prefs: ReminderPrefs, days = 7): PlannedReminder[] {
  if (!prefs.enabled) return [];
  const out: PlannedReminder[] = [];
  const today = format(i.now, 'yyyy-MM-dd');
  const hasSites = i.sites.some((s) => s.status === 'Ongoing');

  for (let d = 0; d < days; d++) {
    const day = startOfDay(addDays(i.now, d));
    const key = format(day, 'yyyy-MM-dd');
    const isToday = key === today;
    const weekday = day.getDay(); // 0 Sunday
    const at = (t: { hours: number; minutes: number }) => set(day, { ...t, seconds: 0, milliseconds: 0 });
    const add = (r: PlannedReminder) => { if (r.at.getTime() > i.now.getTime()) out.push(r); };

    // Attendance, Monday–Saturday at 11
    if (prefs.attendance && hasSites && weekday !== 0) {
      if (isToday) {
        const missing = unmarkedSites(i.attendance, i.sites, today);
        if (missing.length) {
          add({ id: `att-${key}`, at: at(TIMES.attendance), url: '/attendance',
            title: missing.length === 1 ? `Attendance not marked at ${missing[0].site_name}` : `Attendance not marked at ${missing.length} sites`,
            body: 'Mark today’s shifts so wages and project costs stay right.' });
        }
      } else {
        add({ id: `att-${key}`, at: at(TIMES.attendance), url: '/attendance', title: 'Mark today’s attendance', body: 'Record who is working on each project today.' });
      }
    }

    // End-of-day summary, Monday–Saturday at 7 PM
    if (prefs.summary && hasSites && weekday !== 0) {
      const t = isToday ? todaySummary(i.attendance, i.sites, today) : null;
      add({ id: `sum-${key}`, at: at(TIMES.summary), url: '/today',
        title: t && t.workers ? `Today: ${t.workers} ${t.workers === 1 ? 'worker' : 'workers'} · ${shifts(t.shifts)}${i.seesMoney ? ` · ${rupees(t.wages)}` : ''}` : 'Today’s work summary',
        body: t && t.workers ? t.sites.map((s) => `${s.site} ${s.workers}`).join(' · ') : 'See today’s workers, shifts and wages by project.' });
    }

    if (prefs.pay && i.seesMoney) {
      // Weekly pay, Saturday at 6 PM
      if (weekday === 6) {
        const w = d < 7 - ((i.now.getDay() + 6) % 7) ? i.thisWeek : null; // only this week's Saturday has known figures
        add({ id: `pay-${key}`, at: at(TIMES.pay), url: '/pay',
          title: w && w.totalRemainingPending > 0 ? `Pay due this week: ${rupees(w.totalRemainingPending)}` : 'Weekly pay day',
          body: w && w.totalRemainingPending > 0 ? `${w.pendingCount} ${w.pendingCount === 1 ? 'worker' : 'workers'} to pay for ${w.weekLabel}.` : 'Check this week’s wages and pay your workers.' });
      }
      // Monday morning: anything left from last week
      if (weekday === 1) {
        add({ id: `arr-${key}`, at: at(TIMES.arrears), url: '/pay', title: 'Last week’s pay', body: 'Check whether anyone is still owed for last week.' });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
