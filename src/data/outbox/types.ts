import type { OfflineEntity } from '@shared/schemas';

export type OutboxOp = 'upsert' | 'update' | 'delete' | 'rpc';
export type OutboxStatus = 'pending' | 'failed';

/** A file to upload before the row is written; its storage path goes into payload[field]. */
export type OutboxFile = {
  uri: string; bucket: string; path: string; field: string;
  /** 'public': store the public URL (the web reads receipt links that way); default: the storage path. */
  store?: 'path' | 'public';
};

export type OutboxItem = {
  id: string;
  entity: OfflineEntity | string; // table name, or RPC name when op === 'rpc'
  op: OutboxOp;
  payload: Record<string, unknown>;
  file?: OutboxFile | null;
  created_at: number;
  attempts: number;
  next_attempt_at: number;
  last_error: string | null;
  status: OutboxStatus;
};

export type NewOutboxItem = Pick<OutboxItem, 'entity' | 'op' | 'payload'> & { file?: OutboxFile | null };

export interface OutboxStore {
  add(item: OutboxItem): Promise<void>;
  /** Every pending item, due or not, oldest first: the engine decides what may be sent. */
  listQueue(): Promise<OutboxItem[]>;
  listFailed(): Promise<OutboxItem[]>;
  /** All pending items for one entity, oldest first (to overlay on fetched data). */
  listPending(entity: string): Promise<OutboxItem[]>;
  remove(id: string): Promise<void>;
  markFailed(id: string, error: string): Promise<void>;
  scheduleRetry(id: string, attempts: number, nextAttemptAt: number, error: string): Promise<void>;
  /** Puts a failed item back in the queue, due now. */
  requeue(id: string, now: number): Promise<void>;
  /** Replace the payload after a file upload, so a retry doesn't upload twice. */
  updatePayload(id: string, payload: Record<string, unknown>, file: OutboxFile | null): Promise<void>;
  counts(): Promise<{ pending: number; failed: number }>;
}

/** permanent = 4xx (validation, RLS): keep for review. transient = network / 5xx: retry. */
export class SyncError extends Error {
  constructor(message: string, readonly kind: 'permanent' | 'transient', readonly status?: number) {
    super(message);
    this.name = 'SyncError';
  }
}

export interface SyncTransport {
  uploadFile(file: OutboxFile): Promise<string>;
  apply(item: OutboxItem): Promise<void>;
}
