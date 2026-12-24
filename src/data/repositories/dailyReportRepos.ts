import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, subDays } from 'date-fns';
import { supabase } from '../supabase';
import { useSync } from '../SyncProvider';
import { getOutboxStore } from '../outbox/store';
import Storage from '../kvStore';
import { useWorkspace } from '@/auth/AuthProvider';
import { dayKey, localToUpload, mergeReports, toCached, toPayload, type DailyReportRow, type ReportInput } from '@/features/fieldwork/dailyReports';
import { useFieldLog } from '@/features/fieldwork/localLog';
import { useServerFeatures } from './siteRepos';

const db = supabase as unknown as { from: (t: string) => any };
const ENTITY = 'daily_reports';
const key = (orgId: string) => ['dailyReports', orgId] as const;

/** True when the web's `daily_reports` table is there; if not, reports stay on the phone. */
export function useDailyReportsReady(): boolean | undefined {
  const f = useServerFeatures();
  return f.data ? f.data.dailyReports === true : undefined;
}

/** The business's daily reports from the last 180 days, with saves still waiting to send on top. */
export function useDailyReports() {
  const ws = useWorkspace();
  const ready = useDailyReportsReady();
  return useQuery({
    queryKey: key(ws.orgId),
    enabled: ready === true,
    staleTime: 60_000,
    queryFn: async (): Promise<DailyReportRow[]> => {
      const since = format(subDays(new Date(), 180), 'yyyy-MM-dd');
      const { data, error } = await db.from(ENTITY).select('*').eq('org_id', ws.orgId).gte('date', since)
        .order('date', { ascending: false }).limit(1000);
      if (error) throw error;
      const now = new Date().toISOString();
      const pending = (await (await getOutboxStore()).listPending(ENTITY)).filter((i) => i.op === 'upsert')
        .map((i) => ({ project_id: null, photo_paths: [], created_by: ws.userId, created_at: now, updated_at: now, ...i.payload }) as unknown as DailyReportRow);
      return mergeReports((data ?? []) as DailyReportRow[], pending);
    },
  });
}

/** Save (or update) the report for a site and day, offline-safe through the outbox. */
export function useSaveDailyReport() {
  const ws = useWorkspace();
  const sync = useSync();
  const qc = useQueryClient();
  return async (input: ReportInput, existing?: DailyReportRow | null): Promise<DailyReportRow> => {
    const who = { orgId: ws.orgId, userId: ws.userId, name: ws.displayName || null };
    await sync.queue({ entity: ENTITY, op: 'upsert', payload: toPayload(input, who, existing) });
    const row = toCached(input, who, new Date().toISOString(), existing);
    qc.setQueryData<DailyReportRow[]>(key(ws.orgId), (old) => mergeReports(old ?? [], [row]));
    return row;
  };
}

const UPLOADED = 'paintpro.dailyReports.uploaded.v1';

/**
 * Send the reports that were saved only on this phone before, newest per site and day, once per
 * phone. A day that already has a report (from the web or another phone) is left alone.
 */
export function useUploadPhoneReports() {
  const ws = useWorkspace();
  const ready = useDailyReportsReady();
  const { logs } = useFieldLog();
  const reports = useDailyReports();
  const sync = useSync();
  const qc = useQueryClient();
  useEffect(() => {
    if (ready !== true || !reports.isSuccess || !ws.orgId) return;
    const flag = `${UPLOADED}.${ws.orgId}`;
    if (Storage.getItemSync(flag)) return;
    const have = new Set(reports.data.map((r) => dayKey(r.site_id, r.date)));
    const who = { orgId: ws.orgId, userId: ws.userId, name: ws.displayName || null };
    const todo = localToUpload(logs.dailyReports).filter((r) => !have.has(dayKey(r.siteId, r.date)));
    const now = new Date().toISOString();
    (async () => {
      if (todo.length) {
        await sync.queueMany(todo.map((r) => ({ entity: ENTITY, op: 'upsert' as const, payload: toPayload(r, who) })));
        qc.setQueryData<DailyReportRow[]>(key(ws.orgId), (old) => mergeReports(old ?? [], todo.map((r) => toCached(r, who, now))));
      }
      await Storage.setItem(flag, now);
    })().catch(() => {});
  }, [ready, reports.isSuccess, reports.data, logs.dailyReports, ws.orgId, ws.userId, ws.displayName, sync, qc]);
}
