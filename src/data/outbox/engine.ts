import { offlineEntities, isOfflineEntity } from '@shared/schemas';
import { SyncError, type NewOutboxItem, type OutboxItem, type OutboxStore, type SyncTransport } from './types';

export const BACKOFF_BASE_MS = 2_000;
export const BACKOFF_CAP_MS = 5 * 60_000;

/** 2 s, 4 s, 8 s … capped at 5 minutes (guide §9). */
export function backoffDelay(attempts: number): number {
  return Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
}

/** Classify a thrown value or a Supabase error response. */
export function toSyncError(err: unknown, status?: number): SyncError {
  if (err instanceof SyncError) return err;
  const message = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  const code = status ?? (typeof err === 'object' && err && 'status' in err ? Number((err as { status: unknown }).status) : undefined);
  if (code && code >= 400 && code < 500 && code !== 408 && code !== 429) {
    return new SyncError(message, 'permanent', code);
  }
  return new SyncError(message, 'transient', code);
}

/**
 * Validates and queues a write. Throws a zod error if the payload is invalid,
 * so nothing bad is ever queued.
 */
export async function enqueue(
  store: OutboxStore,
  item: NewOutboxItem,
  opts: { id: string; now?: number },
): Promise<OutboxItem> {
  let payload = item.payload;
  if (item.op !== 'rpc' && item.op !== 'delete' && isOfflineEntity(item.entity)) {
    const schema = offlineEntities[item.entity];
    payload = (item.op === 'update' ? schema.partial().parse(payload) : schema.parse(payload)) as Record<string, unknown>;
  }
  const now = opts.now ?? Date.now();
  const row: OutboxItem = {
    id: opts.id,
    entity: item.entity,
    op: item.op,
    payload,
    file: item.file ?? null,
    created_at: now,
    attempts: 0,
    next_attempt_at: now,
    last_error: null,
    status: 'pending',
  };
  await store.add(row);
  return row;
}

/**
 * Tables where two different ids can still be the same record on the server (one mark per worker
 * per day, one report per site per day), and the fields that say so.
 */
const SAME_RECORD: Record<string, string[]> = {
  attendance: ['labour_id', 'date'],
  crew_assignments: ['date'],
  daily_reports: ['site_id', 'date'],
};

/** Must `later` wait for `earlier`? Yes for the same record, or when it points at the earlier one (a cost on a new site). */
export function mustFollow(later: OutboxItem, earlier: OutboxItem): boolean {
  const id = earlier.payload.id;
  if (id != null && Object.values(later.payload).includes(id)) return true;
  const fields = later.entity === earlier.entity ? SAME_RECORD[later.entity] : undefined;
  return !!fields && fields.every((f) => later.payload[f] != null && later.payload[f] === earlier.payload[f]);
}

/**
 * `sent` reached the server, so an older failed write of the same row is out of date: retrying it
 * from Settings would put the old values back. Kept if it holds anything `sent` didn't cover.
 */
async function dropOutdated(store: OutboxStore, sent: OutboxItem) {
  if (sent.payload.id == null) return;
  for (const f of await store.listFailed()) {
    if (f.entity !== sent.entity || f.payload.id !== sent.payload.id || f.created_at > sent.created_at) continue;
    const covered = sent.op === 'delete' || (f.op !== 'delete' && !f.file && Object.keys(f.payload).every((k) => k in sent.payload));
    if (covered) await store.remove(f.id);
  }
}

export type FlushResult = { done: number; failed: number; retrying: number; stoppedEarly: boolean };

/**
 * Sends due items oldest first. Upserts on `id`, so replaying an item is harmless.
 * - permanent error → item kept as failed (shown in Settings → Sync)
 * - transient error → retry later with backoff, and stop: the network is probably down
 * - while an item waits for its retry, later items for the same record wait behind it; others go ahead
 */
export async function flushOutbox(
  store: OutboxStore,
  transport: SyncTransport,
  now: () => number = Date.now,
): Promise<FlushResult> {
  const result: FlushResult = { done: 0, failed: 0, retrying: 0, stoppedEarly: false };
  const waiting: OutboxItem[] = [];

  for (const item of await store.listQueue()) {
    if (item.next_attempt_at > now() || waiting.some((w) => mustFollow(item, w))) {
      waiting.push(item);
      continue;
    }
    try {
      let current = item;
      if (current.file) {
        const path = await transport.uploadFile(current.file);
        const payload = { ...current.payload, [current.file.field]: path };
        await store.updatePayload(current.id, payload, null);
        current = { ...current, payload, file: null };
      }
      await transport.apply(current);
      await store.remove(current.id);
      await dropOutdated(store, current);
      result.done += 1;
    } catch (err) {
      const e = toSyncError(err);
      if (e.kind === 'permanent') {
        await store.markFailed(item.id, e.message);
        result.failed += 1;
        continue;
      }
      const attempts = item.attempts + 1;
      await store.scheduleRetry(item.id, attempts, now() + backoffDelay(attempts), e.message);
      result.retrying += 1;
      result.stoppedEarly = true;
      break;
    }
  }
  return result;
}
