import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { qk } from '../queryClient';
import { newId } from '../ids';
import { useSync } from '../SyncProvider';
import { getOutboxStore } from '../outbox/store';
import { useWorkspace } from '@/auth/AuthProvider';
import { labourSchema, type LabourInput } from '@shared/schemas';
import type { CrewRow, LabourRow } from '@/features/attendance/register';
import type { AdvanceRow } from '@/features/today/summary';
import { applyCrewOps, type CrewOp } from '@/features/crew/logic';
import type { Database } from '@shared/types/database';
import { undoQueued } from '@/data/undo';

export type BankRow = Database['public']['Tables']['labour_bank_accounts']['Row'];

/** Contractor only (RLS also blocks supervisors). */
export function useBankDetails(labourId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['bank', labourId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('labour_bank_accounts').select('*').eq('labour_id', labourId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Save a worker's UPI ID for paying in GPay or PhonePe. Only the UPI ID is sent, so bank
 * account details saved on the web stay as they are. Online-only, like the rest of pay.
 */
export function useSaveUpiId(labourId: string) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (upiId: string) => {
      const { error } = await supabase.from('labour_bank_accounts').upsert(
        { labour_id: labourId, org_id: ws.orgId, user_id: ws.org?.owner_id ?? ws.userId, upi_id: upiId.trim(), updated_at: new Date().toISOString() },
        { onConflict: 'labour_id' },
      );
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank', labourId] }),
  });
}

/** Save a worker's whole bank record: account, IFSC, bank, branch and UPI ID. Online-only and contractor only (RLS). */
export function useSaveBankDetails(labourId: string) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: Pick<BankRow, 'account_holder' | 'account_number' | 'ifsc' | 'bank_name' | 'branch' | 'upi_id'>) => {
      const { error } = await supabase.from('labour_bank_accounts').upsert(
        { ...row, labour_id: labourId, org_id: ws.orgId, user_id: ws.org?.owner_id ?? ws.userId, updated_at: new Date().toISOString() },
        { onConflict: 'labour_id' },
      );
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank', labourId] }),
  });
}

export function useRemoveBankDetails(labourId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('labour_bank_accounts').delete().eq('labour_id', labourId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank', labourId] }),
  });
}

/** Add or edit a painter. Online-only: wages feed payroll (guide §9). */
export function useSaveLabour() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<LabourInput, 'id' | 'org_id' | 'user_id'> & { id?: string; user_id?: string }) => {
      const row = labourSchema.parse({
        ...input,
        id: input.id ?? newId('lab'),
        org_id: ws.orgId,
        user_id: input.user_id ?? ws.org?.owner_id ?? ws.userId,
      });
      const { error } = await supabase.from('labours').upsert(row, { onConflict: 'id' });
      if (error) throw error;
      return row;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.labours(ws.orgId) });
      qc.invalidateQueries({ queryKey: ['today', ws.orgId] });
    },
  });
}

/** Soft delete / restore / mark inactive, same columns as the web. */
export function useSetLabourState() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, change }: { id: string; change: 'delete' | 'restore' | 'deactivate' | 'activate' }) => {
      const patch =
        change === 'delete' ? { is_deleted: true, is_active: false, deleted_at: new Date().toISOString() }
        : change === 'restore' ? { is_deleted: false, is_active: true, deleted_at: null }
        : { is_active: change === 'activate' };
      const { error } = await supabase.from('labours').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.labours(ws.orgId) });
      qc.invalidateQueries({ queryKey: ['today', ws.orgId] });
    },
  });
}

/** Give an advance: a cash handout at site, so it works offline through the outbox. */
export function useGiveAdvance() {
  const ws = useWorkspace();
  const sync = useSync();
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (input: { labour_id: string; date: string; amount: number; reason?: string; payment_mode: 'Cash' | 'PhonePe' | 'GPay'; deduct_week?: string }) => {
      const row: AdvanceRow = {
        id: newId('adv'), org_id: ws.orgId, user_id: ws.org?.owner_id ?? ws.userId, labour_id: input.labour_id,
        date: input.date, amount: input.amount, reason: input.reason?.trim() || null, payment_mode: input.payment_mode,
        is_settled: false, settled_in_payment_id: null, created_at: new Date().toISOString(),
        ...(input.deduct_week ? { deduct_week: input.deduct_week } : {}),
      } as AdvanceRow;
      const item = await sync.queue({ entity: 'advances', op: 'upsert', payload: row as unknown as Record<string, unknown> });
      qc.setQueriesData<{ advances: AdvanceRow[] }>({ queryKey: ['today', ws.orgId] }, (old) =>
        old ? { ...old, advances: [...old.advances.filter((a) => a.id !== row.id), row] } : old);
      const undo = async () => {
        await undoQueued(sync, 'advances', row.id, item.id);
        qc.setQueriesData<{ advances: AdvanceRow[] }>({ queryKey: ['today', ws.orgId] }, (old) =>
          old ? { ...old, advances: old.advances.filter((a) => a.id !== row.id) } : old);
      };
      return { row, offline: !sync.online, undo };
    },
  });
}

/** Take an advance back in another week. Online-only and owner only: the server also corrects the week's saved payment. */
export function useMoveAdvance() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, week }: { id: string; week: string }) => {
      const { error } = await supabase.rpc('move_advance_week', { p_advance_id: id, p_week: week });
      if (error) throw new Error(error.message);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['today', ws.orgId] }),
  });
}

/** Take back only part of a worker's advances this week; the server splits them and corrects the saved payment. */
export function useSetTakeBack() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { labourId: string; week: string; take: number; now: number; restWeek?: string }) => {
      const { error } = await supabase.rpc('set_advance_take_back', { p_labour_id: v.labourId, p_week: v.week, p_take: v.take, p_now: v.now, p_rest_week: v.restWeek });
      if (error) throw new Error(error.message);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['today', ws.orgId] }),
  });
}

/** Queued advances not on the server yet, for the advances list after a refetch. */
export async function pendingAdvances(): Promise<AdvanceRow[]> {
  const items = await (await getOutboxStore()).listPending('advances');
  return items.filter((i) => i.op === 'upsert').map((i) => i.payload as unknown as AdvanceRow);
}

export function useCrewRange(from: string, to: string) {
  const ws = useWorkspace();
  return useQuery({
    queryKey: ['crew-range', ws.orgId, from, to],
    queryFn: async (): Promise<CrewRow[]> => {
      const { data, error } = await supabase.from('crew_assignments').select('*').eq('org_id', ws.orgId).gte('date', from).lte('date', to);
      if (error) throw error;
      const pending = await (await getOutboxStore()).listPending('crew_assignments');
      const ops: CrewOp[] = pending.map((i) => i.op === 'delete'
        ? { op: 'delete', id: String(i.payload.id), date: String(i.payload.date) }
        : { op: 'upsert', row: i.payload as unknown as Omit<CrewRow, 'created_at' | 'updated_at'> });
      return applyCrewOps(data, ops.filter((o) => (o.op === 'delete' ? o.date : o.row.date) >= from && (o.op === 'delete' ? o.date : o.row.date) <= to), new Date().toISOString());
    },
  });
}

/** Crew plan writes are field work: queued in the outbox, shown at once. */
export function useSaveCrew(from: string, to: string) {
  const ws = useWorkspace();
  const sync = useSync();
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (ops: CrewOp[]) => {
      if (ops.length === 0) return;
      await sync.queueMany(ops.map((o) => o.op === 'delete'
        ? { entity: 'crew_assignments', op: 'delete' as const, payload: { id: o.id, date: o.date } }
        : { entity: 'crew_assignments', op: 'upsert' as const, payload: o.row as unknown as Record<string, unknown> }));
      qc.setQueryData<CrewRow[]>(['crew-range', ws.orgId, from, to], (old) => applyCrewOps(old ?? [], ops, new Date().toISOString()));
      // The attendance register's "Copy plan" reads one day.
      qc.invalidateQueries({ queryKey: ['crew', ws.orgId] });
    },
  });
}

export const crewCtx = (ws: ReturnType<typeof useWorkspace>) => ({
  orgId: ws.orgId,
  ownerUserId: ws.org?.owner_id ?? ws.userId,
  newId: () => newId('crew'),
});

export type { LabourRow };
