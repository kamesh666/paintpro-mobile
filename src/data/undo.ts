import { getOutboxStore } from './outbox/store';
import type { SyncValue } from './SyncProvider';

/**
 * Take back an entry made through the outbox. If it hasn't been sent yet (or failed), drop it
 * from the outbox. Then queue a delete of the row as well: it may already be on the server, or
 * be on its way right now. Deleting a row that never arrived does nothing.
 */
export async function undoQueued(sync: Pick<SyncValue, 'discard' | 'queue'>, entity: string, rowId: string, outboxId: string) {
  const store = await getOutboxStore();
  const waiting = [...(await store.listPending(entity)), ...(await store.listFailed())];
  if (waiting.some((i) => i.id === outboxId)) await sync.discard(outboxId);
  await sync.queue({ entity, op: 'delete', payload: { id: rowId } });
}
