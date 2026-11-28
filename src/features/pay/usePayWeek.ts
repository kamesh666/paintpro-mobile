import { useMemo } from 'react';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { weekOverview } from './logic';

/** The week's payroll from the same data as Today (contractor sees payments). */
export function usePayWeek(weekStart: string, weekEnd: string) {
  const data = useTodayData();
  const result = useMemo(() => data.data?.payments
    ? weekOverview({ labours: data.data.labours, weekStart, weekEnd, attendance: data.data.attendance, advances: data.data.advances, payments: data.data.payments })
    : null, [data.data, weekStart, weekEnd]);
  return { ...result, data: data.data, query: data };
}
