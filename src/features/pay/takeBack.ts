/** Words for the week an advance is taken back in. The rule itself is in the shared payroll calculator. */
import { addDays, format, parseISO } from 'date-fns';
import { formatWeekLabel, getMondayAndSundayOfWeek } from '@shared/utils/dateUtils';

const iso = (d: Date) => format(d, 'yyyy-MM-dd');
export const mondayPlus = (monday: string, weeks: number) => iso(addDays(parseISO(monday), weeks * 7));

/** "This week", "Next week", "Last week", or the dates. */
export function weekName(monday: string, today: string): string {
  const now = getMondayAndSundayOfWeek(today).monday;
  if (monday === now) return 'This week';
  if (monday === mondayPlus(now, 1)) return 'Next week';
  if (monday === mondayPlus(now, -1)) return 'Last week';
  return formatWeekLabel(monday, iso(addDays(parseISO(monday), 6)));
}

/** Weeks offered while giving an advance: the week it is given, then the next four. */
export const newAdvanceWeeks = (date: string): string[] => {
  const first = getMondayAndSundayOfWeek(date).monday;
  return [0, 1, 2, 3, 4].map((n) => mondayPlus(first, n));
};
