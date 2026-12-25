import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { qk } from '../queryClient';
import { getOutboxStore } from '../outbox/store';
import { useSync } from '../SyncProvider';
import { newId } from '../ids';
import { useWorkspace } from '@/auth/AuthProvider';
import type { AdvanceRow, PaymentRow } from '@/features/today/summary';
import { pendingAdvances } from './peopleRepos';
import { applyOps, diffForSave, type AttendanceRow, type AttendanceUpsert, type CrewRow, type Drafts, type LabourRow, type SaveOp } from '@/features/attendance/register';

export const laboursRepo = {
  async list(orgId: string): Promise<LabourRow[]> {
    const { data, error } = await supabase.from('labours').select('*').eq('org_id', orgId).order('name');
    if (error) throw error;
    return data;
  },
};

export const attendanceRepo = {
  async listByDate(orgId: string, date: string): Promise<AttendanceRow[]> {
    const { data, error } = await supabase.from('attendance').select('*').eq('org_id', orgId).eq('date', date);
    if (error) throw error;
    return data;
  },
  async listBetween(orgId: string, from: string, to: string): Promise<AttendanceRow[]> {
    const { data, error } = await supabase.from('attendance').select('*').eq('org_id', orgId).gte('date', from).lte('date', to);
    if (error) throw error;
    return data;
  },
};

export const crewRepo = {
  async listByDate(orgId: string, date: string): Promise<CrewRow[]> {
    const { data, error } = await supabase.from('crew_assignments').select('*').eq('org_id', orgId).eq('date', date);
    if (error) throw error;
    return data;
  },
};

/**
 * Queued attendance writes not yet on the server, as save ops. Laid over
 * fetched rows so a refetch while items are queued doesn't undo the screen.
 */
async function pendingAttendanceOps(date: string): Promise<SaveOp[]> {
  const items = await (await getOutboxStore()).listPending('attendance');
  const ops: SaveOp[] = [];
  for (const i of items) {
    const p = i.payload as Record<string, unknown>;
    if (p.date !== date) continue;
    if (i.op === 'delete') ops.push({ op: 'delete', id: String(p.id), labourId: String(p.labour_id) });
    else if (i.op === 'upsert') ops.push({ op: 'upsert', row: p as unknown as AttendanceUpsert });
  }
  return ops;
}

export function useLabours() {
  const ws = useWorkspace();
  return useQuery({ queryKey: qk.labours(ws.orgId), queryFn: () => laboursRepo.list(ws.orgId) });
}

export function useAttendanceDay(date: string) {
  const ws = useWorkspace();
  return useQuery({
    queryKey: qk.attendance(ws.orgId, date),
    queryFn: async () => {
      const [rows, pending] = await Promise.all([attendanceRepo.listByDate(ws.orgId, date), pendingAttendanceOps(date)]);
      return applyOps(rows, pending, new Date().toISOString());
    },
  });
}

export function useCrewDay(date: string) {
  const ws = useWorkspace();
  return useQuery({ queryKey: ['crew', ws.orgId, date], queryFn: () => crewRepo.listByDate(ws.orgId, date) });
}

/**
 * Save a day's register: queue the changed rows in the outbox (works offline),
 * update the cache at once, and send when online.
 */
export function useSaveAttendanceDay(date: string) {
  const ws = useWorkspace();
  const sync = useSync();
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always', // the outbox handles being offline
    mutationFn: async (drafts: Drafts) => {
      const ops = diffForSave(drafts, date, {
        orgId: ws.orgId,
        // Same convention as the web: rows belong to the business owner's account.
        ownerUserId: ws.org?.owner_id ?? ws.userId,
        newId: () => newId('att'),
      });
      if (ops.length === 0) return { ops, queuedWhileOffline: false };
      await sync.queueMany(ops.map((o) =>
        o.op === 'delete'
          ? { entity: 'attendance', op: 'delete' as const, payload: { id: o.id, labour_id: o.labourId, date } }
          : { entity: 'attendance', op: 'upsert' as const, payload: o.row as unknown as Record<string, unknown> },
      ));
      const key = qk.attendance(ws.orgId, date);
      const now = new Date().toISOString();
      qc.setQueryData<AttendanceRow[]>(key, (old) => applyOps(old ?? [], ops, now));
      // Keep the Today figures in step, online or not.
      qc.setQueriesData<{ attendance: AttendanceRow[] }>({ queryKey: ['today', ws.orgId] }, (old) =>
        old ? { ...old, attendance: applyOps(old.attendance, ops, now) } : old);
      return { ops, queuedWhileOffline: !sync.online };
    },
  });
}

/** Supabase returns at most 1000 rows per request: page through with range(). */
export async function fetchAll<R>(page: (from: number, to: number) => PromiseLike<{ data: R[] | null; error: unknown }>): Promise<R[]> {
  const size = 1000;
  const out: R[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

export const ledgerRepo = {
  attendance: (orgId: string) =>
    fetchAll<AttendanceRow>((a, b) => supabase.from('attendance').select('*').eq('org_id', orgId).order('date').order('id').range(a, b)),
  advances: (orgId: string) =>
    fetchAll<AdvanceRow>((a, b) => supabase.from('advances').select('*').eq('org_id', orgId).order('date').order('id').range(a, b)),
  payments: (orgId: string) =>
    fetchAll<PaymentRow>((a, b) => supabase.from('weekly_payments').select('*').eq('org_id', orgId).order('week_start_date').order('id').range(a, b)),
};

/** Everything the Today screen needs, in one query (cached for offline). */
export function useTodayData() {
  const ws = useWorkspace();
  const seesPayroll = ws.role === 'Contractor';
  return useQuery({
    queryKey: ['today', ws.orgId, seesPayroll],
    queryFn: async () => {
      const [labours, attendance, serverAdvances, payments, queuedAdvances] = await Promise.all([
        laboursRepo.list(ws.orgId),
        ledgerRepo.attendance(ws.orgId),
        ledgerRepo.advances(ws.orgId),
        seesPayroll ? ledgerRepo.payments(ws.orgId) : Promise.resolve(null),
        pendingAdvances(),
      ]);
      // Advances given offline and still queued stay visible after a refetch.
      const known = new Set(serverAdvances.map((a) => a.id));
      const advances = [...serverAdvances, ...queuedAdvances.filter((a) => !known.has(a.id))];
      return { labours, attendance, advances, payments };
    },
  });
}
