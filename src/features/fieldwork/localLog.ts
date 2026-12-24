import { useCallback, useEffect, useState } from 'react';
import Storage from '@/data/kvStore';
import { newId } from '@/data/ids';

/**
 * Work entries, checklist decisions and snags, kept on this phone. There are no database tables
 * for these yet (the web app doesn't have them either), so nothing goes to the outbox.
 * Daily reports now save to Supabase (`daily_reports`); the ones here are only the older
 * phone-only reports, uploaded once by useUploadPhoneReports, and the fallback until the table exists.
 */
export type WorkEntry = { id: string; at: string; siteId: string | null; work: string; unit: string; workerId: string; worker: string; qty: number; rate: number };
/** Phone-only daily report (older ones say sun / cloud / rain; newer ones the web's Sunny / Cloudy / Rain / Heavy rain). */
export type DailyReport = { id: string; at: string; siteId: string; date: string; weather: string; present: number; lines: string[]; issues: string };
export type CheckStatus = 'Waiting' | 'Approved' | 'Sent back';
export type SnagStatus = 'Open' | 'Fixed' | 'Verified';
export type Snag = { id: string; at: string; siteId: string; title: string; where: string; status: SnagStatus };

type Logs = {
  workEntries: WorkEntry[];
  dailyReports: DailyReport[];
  /** stage id → decision on its checklist. */
  checks: Record<string, CheckStatus>;
  snags: Snag[];
};

const KEY = 'paintpro.fieldLog.v1';
const empty: Logs = { workEntries: [], dailyReports: [], checks: {}, snags: [] };
let memory: Logs | null = null;
const listeners = new Set<(l: Logs) => void>();

function read(): Logs {
  if (memory) return memory;
  try { memory = { ...empty, ...(JSON.parse(Storage.getItemSync(KEY) ?? '{}') as Partial<Logs>) }; } catch { memory = { ...empty }; }
  return memory!;
}

function write(next: Logs) {
  memory = next;
  Storage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l(next));
}

export function useFieldLog() {
  const [logs, setLogs] = useState<Logs>(read);
  useEffect(() => { listeners.add(setLogs); return () => { listeners.delete(setLogs); }; }, []);
  const update = useCallback((fn: (l: Logs) => Logs) => write(fn(read())), []);
  return {
    logs,
    addWorkEntry: useCallback((e: Omit<WorkEntry, 'id' | 'at'>) =>
      update((l) => ({ ...l, workEntries: [{ ...e, id: newId('we'), at: new Date().toISOString() }, ...l.workEntries].slice(0, 500) })), [update]),
    addDailyReport: useCallback((r: Omit<DailyReport, 'id' | 'at'>) =>
      update((l) => ({ ...l, dailyReports: [{ ...r, id: newId('dr'), at: new Date().toISOString() }, ...l.dailyReports].slice(0, 200) })), [update]),
    setCheck: useCallback((stageId: string, s: CheckStatus) => update((l) => ({ ...l, checks: { ...l.checks, [stageId]: s } })), [update]),
    addSnag: useCallback((s: Omit<Snag, 'id' | 'at' | 'status'>) =>
      update((l) => ({ ...l, snags: [{ ...s, id: newId('sn'), at: new Date().toISOString(), status: 'Open' as const }, ...l.snags] })), [update]),
    advanceSnag: useCallback((id: string) => update((l) => ({
      ...l, snags: l.snags.map((s) => (s.id !== id ? s : { ...s, status: s.status === 'Open' ? 'Fixed' : 'Verified' })),
    })), [update]),
  };
}
