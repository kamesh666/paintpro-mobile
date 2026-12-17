import { addDays, format, parseISO } from 'date-fns';

export type DayStatus = 'worked' | 'leave' | 'notMarked' | 'notJoined';
export type WeekDay<A> = { date: string; status: DayStatus; rows: A[] };

type Att = { date: string; shift_count: number | string };

/**
 * A painter's week day by day, Mon–Sun, up to today. A day with no shifts marked is leave
 * (Sundays too); today stays "not marked yet" until attendance is in. Days before the painter
 * joined aren't counted as leave. Future days aren't listed.
 */
export function weekDays<A extends Att>(weekStart: string, attendance: A[], today: string, joined?: string | null): WeekDay<A>[] {
  const out: WeekDay<A>[] = [];
  for (let i = 0; i < 7; i++) {
    const d = parseISO(weekStart);
    const date = format(addDays(d, i), 'yyyy-MM-dd');
    if (date > today) break;
    const rows = attendance.filter((a) => a.date === date);
    const worked = rows.some((a) => Number(a.shift_count) > 0);
    const status: DayStatus = worked ? 'worked'
      : joined && date < joined.slice(0, 10) ? 'notJoined'
      : date === today ? 'notMarked'
      : 'leave';
    out.push({ date, status, rows: worked ? rows.filter((a) => Number(a.shift_count) > 0) : [] });
  }
  return out;
}

export const leaveDays = (days: WeekDay<unknown>[]) => days.filter((d) => d.status === 'leave').length;

export const DAY_LABEL: Record<Exclude<DayStatus, 'worked'>, string> = {
  leave: 'Leave', notMarked: 'Not marked yet', notJoined: 'Not joined yet',
};
