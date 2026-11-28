import type { OutboxFile, OutboxItem, OutboxStore } from './types';

/** In-memory OutboxStore, used by tests and as a reference for the SQLite one. */
export class MemoryOutboxStore implements OutboxStore {
  items = new Map<string, OutboxItem>();

  async add(item: OutboxItem) {
    if (!this.items.has(item.id)) this.items.set(item.id, { ...item });
  }
  async listDue(now: number) {
    return [...this.items.values()]
      .filter((i) => i.status === 'pending' && i.next_attempt_at <= now)
      .sort((a, b) => a.created_at - b.created_at);
  }
  async listFailed() {
    return [...this.items.values()].filter((i) => i.status === 'failed').sort((a, b) => a.created_at - b.created_at);
  }
  async listPending(entity: string) {
    return [...this.items.values()].filter((i) => i.status === 'pending' && i.entity === entity).sort((a, b) => a.created_at - b.created_at);
  }
  async remove(id: string) {
    this.items.delete(id);
  }
  async markFailed(id: string, error: string) {
    const i = this.items.get(id);
    if (i) this.items.set(id, { ...i, status: 'failed', last_error: error, attempts: i.attempts + 1 });
  }
  async scheduleRetry(id: string, attempts: number, nextAttemptAt: number, error: string) {
    const i = this.items.get(id);
    if (i) this.items.set(id, { ...i, attempts, next_attempt_at: nextAttemptAt, last_error: error });
  }
  async requeue(id: string, now: number) {
    const i = this.items.get(id);
    if (i) this.items.set(id, { ...i, status: 'pending', next_attempt_at: now, last_error: null });
  }
  async updatePayload(id: string, payload: Record<string, unknown>, file: OutboxFile | null) {
    const i = this.items.get(id);
    if (i) this.items.set(id, { ...i, payload, file });
  }
  async counts() {
    let pending = 0;
    let failed = 0;
    for (const i of this.items.values()) i.status === 'failed' ? failed++ : pending++;
    return { pending, failed };
  }
}
