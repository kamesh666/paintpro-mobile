import { format } from 'date-fns';
import type { Href } from 'expo-router';
import { unmarkedSites, type AlertInput } from '@/features/notifications/alerts';

export type JobStep = {
  key: 'attendance' | 'pay' | 'arrears';
  title: string;
  detail: string;
  done: boolean;
  /** Button on the step while it isn't done. */
  action: string;
  href: Href;
};
export type TodayJob = { steps: JobStep[]; done: number; total: number; allDone: boolean };

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Today's job: the few things that have to happen today, like a delivery app's live order card.
 * Attendance Mon–Sat for every ongoing site; on pay day (Sat/Sun) paying this week; any day,
 * last week's pay still owed. The card goes away once every step is done.
 */
export function todayJob(i: AlertInput, opts: { canMark: boolean }): TodayJob {
  const steps: JobStep[] = [];
  const date = format(i.now, 'yyyy-MM-dd');
  const day = i.now.getDay();
  const ongoing = i.sites.filter((s) => s.status === 'Ongoing');

  if (opts.canMark && day !== 0 && ongoing.length > 0) {
    const missing = unmarkedSites(i.attendance, i.sites, date);
    const marked = ongoing.length - missing.length;
    steps.push({
      key: 'attendance', title: 'Mark attendance', done: missing.length === 0, action: 'Mark',
      detail: missing.length === 0 ? `All ${plural(ongoing.length, 'site')} marked`
        : `${marked} of ${plural(ongoing.length, 'site')} marked · ${missing.length === 1 ? `${missing[0].site_name} left` : `${missing[0].site_name} and ${missing.length - 1} more left`}`,
      href: missing[0] ? { pathname: '/attendance', params: { site: missing[0].id } } : '/attendance',
    });
  }

  if (i.seesMoney) {
    const l = i.lastWeek;
    if (l && l.totalRemainingPending > 0) {
      steps.push({ key: 'arrears', title: 'Clear last week’s pay', done: false, action: 'Pay',
        detail: `${rupees(l.totalRemainingPending)} to ${plural(l.pendingCount, 'worker')} for ${l.weekLabel}`, href: '/pay' });
    }
    const w = i.thisWeek;
    if (w && (day === 6 || day === 0) && w.totalNetPayable > 0) {
      const left = w.totalRemainingPending;
      steps.push({ key: 'pay', title: 'Pay this week', done: left <= 0, action: 'Pay',
        detail: left <= 0 ? `All paid · ${rupees(w.totalDisbursed)}` : `${rupees(left)} to ${plural(w.pendingCount, 'worker')}${w.totalDisbursed > 0 ? ` · ${rupees(w.totalDisbursed)} paid` : ''}`,
        href: '/pay' });
    }
  }

  const done = steps.filter((s) => s.done).length;
  return { steps, done, total: steps.length, allDone: steps.length > 0 && done === steps.length };
}
