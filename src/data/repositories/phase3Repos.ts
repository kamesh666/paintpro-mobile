import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '../supabase';
import { newId } from '../ids';
import { qk } from '../queryClient';
import { useSync } from '../SyncProvider';
import { getOutboxStore } from '../outbox/store';
import { useWorkspace } from '@/auth/AuthProvider';
import { calculateMeasurementTotals, parseCategories, type EstimateRow } from '@/features/sites/estimate';
import { stateAfterDispatch, stateAfterReceipt, transferType, type CheckRow, type EquipmentRow, type TransferRow } from '@/features/equipment/logic';
import type { EngineerRow } from '@/features/engineers/logic';
import type { MeasurementCategory } from '@shared/types';

const db = supabase as unknown as { from: (t: string) => any };
const owner = (ws: ReturnType<typeof useWorkspace>) => ws.org?.owner_id ?? ws.userId;

async function orgRows<R>(table: string, orgId: string, order: string): Promise<R[]> {
  const out: R[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select('*').eq('org_id', orgId).order(order).order('id').range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

async function overlay<R extends { id: string }>(entity: string, rows: R[]): Promise<R[]> {
  const pending = await (await getOutboxStore()).listPending(entity);
  const m = new Map(rows.map((r) => [r.id, r]));
  for (const i of pending) {
    const id = String(i.payload.id);
    const cur = m.get(id);
    if (i.op === 'update') { if (cur) m.set(id, { ...cur, ...i.payload }); }
    else if (i.op === 'upsert') m.set(id, { ...(cur ?? {}), ...i.payload } as unknown as R);
  }
  return [...m.values()];
}

// ---- Estimate (contractor, online) ------------------------------------------

export function useEstimate(siteId: string) {
  const ws = useWorkspace();
  return useQuery({
    queryKey: ['estimate', ws.orgId, siteId],
    queryFn: async (): Promise<EstimateRow | null> => {
      const { data, error } = await supabase.from('site_measurements').select('*').eq('site_id', siteId).order('last_updated', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveEstimate(siteId: string) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { existing: EstimateRow | null; categories: MeasurementCategory[]; discount: number; tax: number; syncBudget?: boolean }) => {
      const e = calculateMeasurementTotals({ categories: input.categories, discount_amount: input.discount, tax_percent: input.tax });
      const now = new Date().toISOString();
      const row = {
        id: input.existing?.id ?? newId('meas'), org_id: ws.orgId, user_id: input.existing?.user_id ?? owner(ws), site_id: siteId,
        categories: e.categories as unknown as EstimateRow['categories'], total_area_sqft: e.total_area_sqft, gross_amount: e.gross_amount,
        discount_amount: e.discount_amount, tax_percent: e.tax_percent, tax_amount: e.tax_amount, final_estimate_total: e.final_estimate_total,
        notes: input.existing?.notes ?? null, last_updated: now, created_at: input.existing?.created_at ?? now,
        synced_to_budget_amount: input.syncBudget ? e.final_estimate_total : input.existing?.synced_to_budget_amount ?? null,
        synced_at: input.syncBudget ? now : input.existing?.synced_at ?? null,
      };
      const { error } = await supabase.from('site_measurements').upsert(row, { onConflict: 'id' });
      if (error) throw error;
      if (input.syncBudget) {
        const { error: e2 } = await supabase.from('sites').update({ total_budget: e.final_estimate_total }).eq('id', siteId);
        if (e2) throw new Error(`Estimate saved, but the budget wasn't updated: ${e2.message}`);
      }
      return row;
    },
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ['estimate', ws.orgId, siteId] });
      if (v.syncBudget) qc.invalidateQueries({ queryKey: qk.sites(ws.orgId) });
    },
  });
}

export { parseCategories };

// ---- Equipment (field work: offline-capable) ---------------------------------

export function useEquipment() {
  const ws = useWorkspace();
  return useQuery({
    queryKey: ['equipment', ws.orgId],
    queryFn: async () => {
      const [items, transfers, checks] = await Promise.all([
        orgRows<EquipmentRow>('equipment_items', ws.orgId, 'equipment_code'),
        orgRows<TransferRow>('equipment_transfers', ws.orgId, 'transfer_date'),
        orgRows<CheckRow>('equipment_check_events', ws.orgId, 'date'),
      ]);
      return {
        items: await overlay('equipment_items', items),
        transfers: await overlay('equipment_transfers', transfers),
        checks: await overlay('equipment_check_events', checks),
      };
    },
  });
}

type EquipData = { items: EquipmentRow[]; transfers: TransferRow[]; checks: CheckRow[] };

function usePatchEquipment() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return (fn: (d: EquipData) => EquipData) => qc.setQueryData<EquipData>(['equipment', ws.orgId], (old) => (old ? fn(old) : old));
}

const nowTime = () => format(new Date(), 'HH:mm');

export function useDispatchEquipment() {
  const ws = useWorkspace();
  const sync = useSync();
  const patch = usePatchEquipment();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (input: {
      item: EquipmentRow; to: { type: 'Site' | 'Warehouse' | 'Maintenance / Service Center'; siteId?: string; siteName?: string };
      condition: string; recipient?: { id: string; name: string } | null; carrier?: { id: string; name: string } | null; vehicle?: string; notes?: string;
    }) => {
      const { item } = input;
      const now = new Date().toISOString();
      const t = {
        id: newId('tr'), org_id: ws.orgId, user_id: owner(ws), equipment_id: item.id, equipment_name: item.name,
        transfer_date: format(new Date(), 'yyyy-MM-dd'), transfer_time: nowTime(),
        transfer_type: transferType(item.current_location_type, input.to.type),
        from_location_type: item.current_location_type, from_site_id: item.current_site_id, from_site_name: item.current_site_name ?? (item.current_location_type === 'Warehouse' ? 'Central Warehouse' : null),
        dispatched_by_labour_id: null, dispatched_by_name: ws.displayName, condition_on_dispatch: input.condition,
        dispatch_notes: input.notes?.trim() || null, dispatch_photo_url: null,
        to_location_type: input.to.type, to_site_id: input.to.siteId ?? null, to_site_name: input.to.siteName ?? (input.to.type === 'Warehouse' ? 'Central Warehouse' : input.to.type),
        assigned_recipient_labour_id: input.recipient?.id ?? null, assigned_recipient_name: input.recipient?.name ?? null,
        transported_by_labour_id: input.carrier?.id ?? null, transported_by_name: input.carrier?.name ?? null, vehicle_or_mode: input.vehicle?.trim() || null,
        status: 'In-Transit', received_at: null, received_by_labour_id: null, received_by_name: null, condition_on_receipt: null,
        receipt_notes: null, receipt_photo_url: null, created_at: now,
      };
      const state = stateAfterDispatch(item, input.condition, now);
      await sync.queueMany([
        { entity: 'equipment_transfers', op: 'upsert', payload: t },
        { entity: 'equipment_items', op: 'update', payload: state },
      ]);
      patch((d) => ({ ...d, transfers: [...d.transfers, t as unknown as TransferRow], items: d.items.map((x) => (x.id === item.id ? { ...x, ...state } : x)) }));
      return { offline: !sync.online };
    },
  });
}

export function useReceiveEquipment() {
  const ws = useWorkspace();
  const sync = useSync();
  const patch = usePatchEquipment();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (input: { item: EquipmentRow; transfer: TransferRow; condition: string; notes?: string }) => {
      const now = new Date().toISOString();
      const change = {
        id: input.transfer.id, status: 'Completed', received_at: now,
        received_by_labour_id: input.transfer.assigned_recipient_labour_id, received_by_name: input.transfer.assigned_recipient_name ?? ws.displayName,
        condition_on_receipt: input.condition, receipt_notes: input.notes?.trim() || null,
      };
      const state = stateAfterReceipt(input.item, input.transfer, input.condition, now);
      await sync.queueMany([
        { entity: 'equipment_transfers', op: 'update', payload: change },
        { entity: 'equipment_items', op: 'update', payload: state },
      ]);
      patch((d) => ({
        ...d,
        transfers: d.transfers.map((x) => (x.id === input.transfer.id ? { ...x, ...change } : x)),
        items: d.items.map((x) => (x.id === input.item.id ? { ...x, ...state } : x)),
      }));
      return { offline: !sync.online };
    },
  });
}

export function useEquipmentCheck() {
  const ws = useWorkspace();
  const sync = useSync();
  const patch = usePatchEquipment();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (input: { item: EquipmentRow; eventType: string; condition: string; cleaned: boolean; issues?: string; hours?: number | null }) => {
      const today = format(new Date(), 'yyyy-MM-dd');
      const ev = {
        id: newId('chk'), org_id: ws.orgId, user_id: owner(ws), equipment_id: input.item.id, equipment_name: input.item.name,
        site_id: input.item.current_site_id, site_name: input.item.current_site_name, labour_id: input.item.assigned_to_labour_id, labour_name: input.item.assigned_to_labour_name,
        date: today, time: nowTime(), event_type: input.eventType, condition: input.condition, is_cleaned_and_secured: input.cleaned,
        issues_reported: input.issues?.trim() || null, photo_url: null, operating_hours: input.hours ?? null, notes: null, created_at: new Date().toISOString(),
      };
      const state = {
        id: input.item.id, status: input.item.status, current_location_type: input.item.current_location_type, current_site_id: input.item.current_site_id,
        current_site_name: input.item.current_site_name, assigned_to_labour_id: input.item.assigned_to_labour_id, assigned_to_labour_name: input.item.assigned_to_labour_name,
        condition_status: input.condition, last_transfer_date: input.item.last_transfer_date, last_inspected_date: today,
      };
      await sync.queueMany([
        { entity: 'equipment_check_events', op: 'upsert', payload: ev },
        { entity: 'equipment_items', op: 'update', payload: state },
      ]);
      patch((d) => ({ ...d, checks: [...d.checks, ev as unknown as CheckRow], items: d.items.map((x) => (x.id === input.item.id ? { ...x, ...state } : x)) }));
      return { offline: !sync.online };
    },
  });
}

// ---- Engineers & builders (contractor, online) --------------------------------

export function useEngineers() {
  const ws = useWorkspace();
  return useQuery({ queryKey: ['engineers', ws.orgId], queryFn: () => orgRows<EngineerRow>('engineers_builders', ws.orgId, 'name') });
}

export function useSaveEngineer() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (e: Pick<EngineerRow, 'entity_type' | 'name' | 'company_name' | 'phone_number' | 'email' | 'commission_rate_percent' | 'notes'> & { id?: string; created_at?: string; user_id?: string; total_projects_referred?: number }) => {
      const now = new Date().toISOString();
      const { error } = await supabase.from('engineers_builders').upsert({
        ...e, id: e.id ?? newId('eng'), org_id: ws.orgId, user_id: e.user_id ?? owner(ws), address: null,
        total_projects_referred: e.total_projects_referred ?? 0, created_at: e.created_at ?? now, updated_at: now,
      }, { onConflict: 'id' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['engineers', ws.orgId] }),
  });
}

/** Link a site to an engineer. Needs sites.engineer_builder_id (migration 2). */
export function useLinkSiteToEngineer() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ siteId, engineerId }: { siteId: string; engineerId: string | null }) => {
      const { error } = await db.from('sites').update({ engineer_builder_id: engineerId }).eq('id', siteId);
      if (error) throw new Error(error.code === '42703' || error.code === 'PGRST204'
        ? 'Linking sites needs the database update (migration 2 adds sites.engineer_builder_id).' : error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.sites(ws.orgId) }),
  });
}

// ---- Team (contractor, online, via the manage-supervisor edge function) -------

async function invokeTeam(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('manage-supervisor', { body });
  if (error) {
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      const payload = ctx && typeof ctx.json === 'function' ? await ctx.json() : null;
      if (payload?.error) message = payload.error;
    } catch { /* keep the generic message */ }
    if (/failed to send a request/i.test(message)) message = 'Check your internet, then try again.';
    throw new Error(message);
  }
  return data;
}

/** The business's supervisors, oldest first. */
export function useTeam(enabled: boolean) {
  const ws = useWorkspace();
  return useQuery({
    queryKey: qk.team(ws.orgId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('organization_members').select('*').eq('org_id', ws.orgId).order('created_at');
      if (error) throw error;
      return data;
    },
    select: (rows) => rows.filter((m) => m.role === 'Supervisor'),
  });
}

export function useTeamAction() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: invokeTeam,
    // Fail straight away when offline: a paused change would be saved on the phone, password included.
    networkMode: 'always',
    gcTime: 0,
    // Not awaited, so the screen hears back even if the reload removes the person it is showing.
    onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.team(ws.orgId) }); },
  });
}
