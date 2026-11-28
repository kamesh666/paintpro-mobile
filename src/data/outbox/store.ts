import { getDb } from '../db';
import { SQLiteOutboxStore } from './sqliteStore';
import type { OutboxStore } from './types';

let store: OutboxStore | null = null;

/** The app's single outbox, shared by SyncProvider and repositories. */
export async function getOutboxStore(): Promise<OutboxStore> {
  if (!store) store = new SQLiteOutboxStore(await getDb());
  return store;
}
