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

export type FlushResult = { done: number; failed: number; retrying: number; stoppedEarly: boolean };

/**
 * Sends due items oldest first. Upserts on `id`, so replaying an item is harmless.
 * - permanent error → item kept as failed (shown in Settings → Sync)
 * - transient error → retry later with backoff, and stop: the network is probably down,
 *   and later items for the same rows must not overtake this one.
 */
export async function flushOutbox(
  store: OutboxStore,
  transport: SyncTransport,
  now: () => number = Date.now,
): Promise<FlushResult> {
  const result: FlushResult = { done: 0, failed: 0, retrying: 0, stoppedEarly: false };
  const due = await store.listDue(now());

  for (const item of due) {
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
