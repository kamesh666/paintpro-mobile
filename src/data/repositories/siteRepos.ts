import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from '../supabase';
import { qk } from '../queryClient';
import { newId } from '../ids';
import { useSync } from '../SyncProvider';
import { getOutboxStore } from '../outbox/store';
import { useWorkspace } from '@/auth/AuthProvider';
import { COMPOSITE_WORK_PRESETS, generateAllocatedStages } from '@shared/lib/calculators/stage-allocator';
import type { SiteConditionType } from '@shared/types';
import type { ClientPaymentRow, ExpenseRow, MaterialRow, PhotoRow, SiteRow, StageRow, TradePlanRow } from '@/features/sites/logic';
import { undoQueued } from '@/data/undo';

const db = supabase as unknown as { from: (t: string) => any };

async function fetchAll<R>(table: string, orgId: string, order: string): Promise<R[]> {
  const out: R[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select('*').eq('org_id', orgId).order(order).order('id').range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

type Ledger = { materials: MaterialRow[]; expenses: ExpenseRow[]; stages: StageRow[]; photos: PhotoRow[]; plans: TradePlanRow[]; payments: ClientPaymentRow[] | null };

/** Lay queued outbox writes over fetched rows, so offline entries survive a refetch. */
async function overlay<R extends { id: string }>(entity: string, rows: R[]): Promise<R[]> {
  const pending = await (await getOutboxStore()).listPending(entity);
  const m = new Map(rows.map((r) => [r.id, r]));
  for (const i of pending) {
    const id = String(i.payload.id);
    if (i.op === 'delete') m.delete(id);
    else if (i.op === 'update') { const cur = m.get(id); if (cur) m.set(id, { ...cur, ...i.payload }); }
    else m.set(id, { ...(m.get(id) ?? {}), ...i.payload, ...(i.file ? { [i.file.field]: i.file.uri } : {}) } as unknown as R);
  }
  return [...m.values()];
}

/** Everything the site screens need besides attendance (which comes from useTodayData). */
export function useSiteLedger() {
  const ws = useWorkspace();
  const contractor = ws.role === 'Contractor';
  return useQuery({
    queryKey: ['siteLedger', ws.orgId, contractor],
    queryFn: async (): Promise<Ledger> => {
      const [materials, expenses, stages, photos, payments, plans] = await Promise.all([
        fetchAll<MaterialRow>('materials', ws.orgId, 'dispatch_date'),
        fetchAll<ExpenseRow>('site_expenses', ws.orgId, 'date'),
        fetchAll<StageRow>('site_stages', ws.orgId, 'order_index'),
        // site_photos select is contractor-only until migration 3; a supervisor just sees none.
        fetchAll<PhotoRow>('site_photos', ws.orgId, 'taken_at').catch(() => [] as PhotoRow[]),
        contractor ? fetchAll<ClientPaymentRow>('client_payments', ws.orgId, 'payment_date') : Promise.resolve(null),
        fetchAll<TradePlanRow>('site_trade_stage_plans', ws.orgId, 'stage_order').catch(() => [] as TradePlanRow[]),
      ]);
      return {
        materials: await overlay('materials', materials),
        expenses: await overlay('site_expenses', expenses),
        stages: await overlay('site_stages', stages),
        photos: await overlay('site_photos', photos),
        plans: await overlay('site_trade_stage_plans', plans),
        payments,
      };
    },
  });
}

/**
 * Which database pieces exist. Photos need the new site_photos columns
 * (migration 2) and the private buckets + storage policies (migration 3).
 */
export function useServerFeatures() {
  const ws = useWorkspace();
  return useQuery({
    queryKey: ['serverFeatures', ws.orgId],
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const cols = await db.from('site_photos').select('stage_category').limit(1);
      const store = await supabase.storage.from('site-photos').list(ws.orgId, { limit: 1 });
      const loc = await db.from('sites').select('latitude').limit(1);
      const chk = await db.from('attendance_checkins').select('id').limit(1);
      const rep = await db.from('daily_reports').select('id').limit(1);
      return { photoColumns: !cols.error, storage: !store.error, siteLocation: !loc.error, checkins: !chk.error, dailyReports: !rep.error };
    },
  });
}

function useLedgerPatch() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return (fn: (l: Ledger) => Ledger) =>
    qc.setQueriesData<Ledger>({ queryKey: ['siteLedger', ws.orgId] }, (old) => (old ? fn(old) : old));
}

const owner = (ws: ReturnType<typeof useWorkspace>) => ws.org?.owner_id ?? ws.userId;

/** Shrink to 1600 px JPEG 0.7 before it is queued (guide §13). */
export async function compressPhoto(uri: string): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width: 1600 }).renderAsync();
  const out = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return out.uri;
}

/** New site (contractor, online) and, optionally, standard stages from a web preset. */
export function useCreateSite() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      site_name: string; client_name: string; address: string; site_type: 'Contract' | 'Labour-Based';
      total_budget: number; client_rate_per_shift: number | null; start_date: string; presetId: string | null;
      location?: SiteLocationInput;
    }) => {
      const id = newId('site');
      const now = new Date().toISOString();
      const { presetId, location, ...fields } = input;
      const { error } = await supabase.from('sites').insert({
        ...fields, ...locationColumns(location), id, org_id: ws.orgId, user_id: owner(ws), status: 'Ongoing', address: fields.address || null, created_at: now, updated_at: now,
      });
      if (error) throw error;
      const preset = presetId ? COMPOSITE_WORK_PRESETS.find((p) => p.id === presetId) : null;
      if (preset && input.total_budget > 0) {
        const stages = generateAllocatedStages({
          siteId: id, userId: owner(ws), orgId: ws.orgId, specificationText: preset.specification,
          condition: preset.defaultCondition as SiteConditionType, totalBudget: input.total_budget,
        });
        const { error: e2 } = await supabase.from('site_stages').insert(stages.map((s) => ({ ...s, description: s.description ?? null, completion_date: null })));
        if (e2) throw new Error(`Site created, but stages failed: ${e2.message}`);
      }
      return id;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.sites(ws.orgId) });
      qc.invalidateQueries({ queryKey: ['siteLedger', ws.orgId] });
    },
  });
}

/** undefined = leave the location columns alone (e.g. the database doesn't have them yet); null = clear. */
export type SiteLocationInput = { lat: number; lng: number; accuracy: number | null } | null | undefined;
function locationColumns(l: SiteLocationInput) {
  if (l === undefined) return {};
  return l
    ? { latitude: l.lat, longitude: l.lng, location_accuracy_m: l.accuracy, location_updated_at: new Date().toISOString() }
    : { latitude: null, longitude: null, location_accuracy_m: null, location_updated_at: null };
}

export type SiteEdit = {
  site_name: string; client_name: string; address: string | null; site_type: 'Contract' | 'Labour-Based'; status: 'Ongoing' | 'On Hold' | 'Completed';
  total_budget: number; client_rate_per_shift: number | null; start_date: string; end_date: string | null; notes: string | null;
};

/** Edit a project's details (contractor, online). Stages, money and photos are left as they are. */
export function useUpdateSite() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, location, ...fields }: SiteEdit & { id: string; location?: SiteLocationInput }) => {
      const { error } = await supabase.from('sites').update({ ...fields, ...locationColumns(location), updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.sites(ws.orgId) });
      qc.invalidateQueries({ queryKey: ['siteLedger', ws.orgId] });
    },
  });
}

export function useAddMaterial() {
  const ws = useWorkspace();
  const sync = useSync();
  const patch = useLedgerPatch();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (m: Omit<MaterialRow, 'id' | 'org_id' | 'user_id' | 'created_at' | 'reimbursement_date' | 'reimbursement_ref' | 'is_reimbursed'>) => {
      const row = { ...m, id: newId('mat'), org_id: ws.orgId, user_id: owner(ws), is_reimbursed: false,
        reimbursement_date: null, reimbursement_ref: null, created_at: new Date().toISOString() } as MaterialRow;
      const item = await sync.queue({ entity: 'materials', op: 'upsert', payload: row as unknown as Record<string, unknown> });
      patch((l) => ({ ...l, materials: [...l.materials, row] }));
      const undo = async () => {
        await undoQueued(sync, 'materials', row.id, item.id);
        patch((l) => ({ ...l, materials: l.materials.filter((x) => x.id !== row.id) }));
      };
      return { offline: !sync.online, undo };
    },
  });
}

export function useAddExpense() {
  const ws = useWorkspace();
  const sync = useSync();
  const patch = useLedgerPatch();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (input: { site_id: string; date: string; category: string; item_description: string; amount: number; payment_mode: 'Cash' | 'PhonePe' | 'GPay'; receiptUri?: string | null }) => {
      const { receiptUri, ...e } = input;
      const id = newId('exp');
      const now = new Date().toISOString();
      const row = { ...e, id, org_id: ws.orgId, user_id: owner(ws), receipt_photo_url: null, notes: null, created_at: now, updated_at: now } as ExpenseRow;
      const file = receiptUri
        ? { uri: await compressPhoto(receiptUri), bucket: 'site-expense-receipts', path: `${ws.orgId}/${e.site_id}/${id}.jpg`, field: 'receipt_photo_url', store: 'public' as const }
        : null;
      const item = await sync.queue({ entity: 'site_expenses', op: 'upsert', payload: row as unknown as Record<string, unknown>, file });
      patch((l) => ({ ...l, expenses: [...l.expenses, { ...row, receipt_photo_url: file?.uri ?? null }] }));
      const undo = async () => {
        await undoQueued(sync, 'site_expenses', row.id, item.id);
        patch((l) => ({ ...l, expenses: l.expenses.filter((x) => x.id !== row.id) }));
      };
      return { offline: !sync.online, undo };
    },
  });
}

export function useAddPhoto() {
  const ws = useWorkspace();
  const sync = useSync();
  const patch = useLedgerPatch();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (input: { site_id: string; uri: string; stage_category: 'Before' | 'During' | 'After'; caption: string }) => {
      const id = newId('photo');
      const local = await compressPhoto(input.uri);
      const row = {
        id, org_id: ws.orgId, user_id: owner(ws), site_id: input.site_id, photo_url: 'pending-upload', caption: input.caption.trim() || null,
        taken_at: new Date().toISOString(), stage_category: input.stage_category, is_starred: false, captured_by_name: ws.displayName,
      };
      await sync.queue({ entity: 'site_photos', op: 'upsert', payload: row,
        file: { uri: local, bucket: 'site-photos', path: `${ws.orgId}/${input.site_id}/${id}.jpg`, field: 'photo_url' } });
      patch((l) => ({ ...l, photos: [...l.photos, { ...row, photo_url: local, created_at: row.taken_at } as unknown as PhotoRow] }));
      return { offline: !sync.online };
    },
  });
}

export function useUpdateRow(entity: 'site_stages' | 'site_photos' | 'site_trade_stage_plans') {
  const sync = useSync();
  const patch = useLedgerPatch();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (change: { id: string } & Record<string, unknown>) => {
      await sync.queue({ entity, op: 'update', payload: change });
      const key = entity === 'site_stages' ? 'stages' : entity === 'site_photos' ? 'photos' : 'plans';
      patch((l) => ({ ...l, [key]: (l[key] as { id: string }[]).map((r) => (r.id === change.id ? { ...r, ...change } : r)) }));
    },
  });
}

/** Mark client-reimbursed materials as claimed (contractor, online). */
export function useMarkClaimed() {
  const patch = useLedgerPatch();
  return useMutation({
    mutationFn: async ({ ids, ref }: { ids: string[]; ref?: string }) => {
      const date = new Date().toISOString().slice(0, 10);
      const { error } = await supabase.from('materials')
        .update({ is_reimbursed: true, reimbursement_date: date, reimbursement_ref: ref || null }).in('id', ids);
      if (error) throw error;
      patch((l) => ({ ...l, materials: l.materials.map((m) => (ids.includes(m.id) ? { ...m, is_reimbursed: true, reimbursement_date: date } : m)) }));
    },
  });
}

/** Signed URLs for private photos; local file:// paths (not uploaded yet) pass through. */
export function useSignedUrls(bucket: string, paths: string[]) {
  const remote = paths.filter((p) => p && !p.startsWith('file:') && !p.startsWith('http') && !p.startsWith('data:'));
  const q = useQuery({
    queryKey: ['signed', bucket, remote.join('|')],
    enabled: remote.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(remote, 3600);
      if (error) throw error;
      return new Map(data.map((d) => [d.path ?? '', d.signedUrl]));
    },
  });
  return (p: string) => (p.startsWith('file:') || p.startsWith('http') || p.startsWith('data:') ? p : q.data?.get(p) ?? null);
}

export type { SiteRow };

/** Record money received from the client (contractor, online: guide §9). */
export function useAddClientPayment() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { site_id: string; amount: number; payment_date: string; payment_mode: 'Cash' | 'PhonePe' | 'GPay'; transaction_ref?: string; notes?: string }) => {
      const now = new Date().toISOString();
      const { error } = await supabase.from('client_payments').insert({
        ...p, id: newId('cpay'), org_id: ws.orgId, user_id: owner(ws),
        transaction_ref: p.transaction_ref?.trim() || null, notes: p.notes?.trim() || null, created_at: now,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['siteLedger', ws.orgId] }),
  });
}
