import { useCallback } from 'react';
import { accountStore } from '@/data/accountStore';

/**
 * Who was marked absent each day, kept on this phone only. The database (and the web) store an
 * absence as "no attendance row", which looks the same as "not marked yet". This keeps the two
 * apart on the phone that did the marking; other phones show those workers as not marked.
 */
export type Absences = Record<string, string[]>; // yyyy-MM-dd → labour ids

const KEEP_DAYS = 60;
const NONE: string[] = [];

/** Replace one day's list, keeping only the latest days. */
export function withDay(all: Absences, date: string, labourIds: string[]): Absences {
  const next = { ...all, [date]: labourIds };
  const days = Object.keys(next).sort().slice(-KEEP_DAYS);
  return Object.fromEntries(days.map((d) => [d, next[d]]));
}

const { read, write, use: useStored } = accountStore<Absences>('paintpro.absences.v1', (saved) => saved ?? {});

export function useAbsences(date: string) {
  const all = useStored();
  const save = useCallback((labourIds: string[]) => write(withDay(read(), date, labourIds)), [date]);
  return { absentIds: all[date] ?? NONE, saveAbsences: save };
}
