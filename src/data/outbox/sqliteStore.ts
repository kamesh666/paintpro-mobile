import type { SQLiteDatabase } from 'expo-sqlite';
import type { OutboxFile, OutboxItem, OutboxStore } from './types';

type Row = {
  id: string;
  entity: string;
  op: OutboxItem['op'];
  payload: string;
  file: string | null;
  created_at: number;
  attempts: number;
  next_attempt_at: number;
  last_error: string | null;
  status: OutboxItem['status'];
};

const toItem = (r: Row): OutboxItem => ({
  ...r,
  payload: JSON.parse(r.payload),
  file: r.file ? (JSON.parse(r.file) as OutboxFile) : null,
});

export class SQLiteOutboxStore implements OutboxStore {
  constructor(private db: SQLiteDatabase) {}

  async add(i: OutboxItem) {
    await this.db.runAsync(
      `insert or ignore into outbox (id, entity, op, payload, file, created_at, attempts, next_attempt_at, last_error, status)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      i.id, i.entity, i.op, JSON.stringify(i.payload), i.file ? JSON.stringify(i.file) : null,
      i.created_at, i.attempts, i.next_attempt_at, i.last_error, i.status,
    );
  }

  async listDue(now: number) {
    const rows = await this.db.getAllAsync<Row>(
      `select * from outbox where status = 'pending' and next_attempt_at <= ? order by created_at, id`, now,
    );
    return rows.map(toItem);
  }

  async listFailed() {
    const rows = await this.db.getAllAsync<Row>(`select * from outbox where status = 'failed' order by created_at`);
    return rows.map(toItem);
  }

  async listPending(entity: string) {
    const rows = await this.db.getAllAsync<Row>(
      `select * from outbox where status = 'pending' and entity = ? order by created_at, id`, entity,
    );
    return rows.map(toItem);
  }

  async remove(id: string) {
    await this.db.runAsync(`delete from outbox where id = ?`, id);
  }

  async markFailed(id: string, error: string) {
    await this.db.runAsync(
      `update outbox set status = 'failed', last_error = ?, attempts = attempts + 1 where id = ?`, error, id,
    );
  }

  async scheduleRetry(id: string, attempts: number, nextAttemptAt: number, error: string) {
    await this.db.runAsync(
      `update outbox set attempts = ?, next_attempt_at = ?, last_error = ? where id = ?`,
      attempts, nextAttemptAt, error, id,
    );
  }

  async requeue(id: string, now: number) {
    await this.db.runAsync(
      `update outbox set status = 'pending', next_attempt_at = ?, last_error = null where id = ?`, now, id,
    );
  }

  async updatePayload(id: string, payload: Record<string, unknown>, file: OutboxFile | null) {
    await this.db.runAsync(
      `update outbox set payload = ?, file = ? where id = ?`,
      JSON.stringify(payload), file ? JSON.stringify(file) : null, id,
    );
  }

  async counts() {
    const r = await this.db.getFirstAsync<{ pending: number; failed: number }>(
      `select coalesce(sum(status = 'pending'), 0) as pending, coalesce(sum(status = 'failed'), 0) as failed from outbox`,
    );
    return { pending: r?.pending ?? 0, failed: r?.failed ?? 0 };
  }
}
