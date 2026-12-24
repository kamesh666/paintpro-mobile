import { backoffDelay, enqueue, flushOutbox, toSyncError, BACKOFF_CAP_MS } from './engine';
import { MemoryOutboxStore } from './memoryStore';
import { SyncError, type OutboxItem, type SyncTransport } from './types';

const attendance = (over: Record<string, unknown> = {}) => ({
  id: 'att-1', org_id: 'org-1', user_id: 'u-1', labour_id: 'lab-1', date: '2026-11-27',
  site_id: 'site-1', shift_count: 1, wage_for_day: 800, is_casual_work: false, ...over,
});

/** Fake server: rows by table and id, so replays can be checked for idempotency. */
function fakeServer() {
  const tables = new Map<string, Map<string, Record<string, unknown>>>();
  const calls: OutboxItem[] = [];
  const uploads: string[] = [];
  let failWith: SyncError | null = null;
  const transport: SyncTransport = {
    async uploadFile(f) { uploads.push(f.path); return f.path; },
    async apply(item) {
      calls.push(item);
      if (failWith) throw failWith;
      const t = tables.get(item.entity) ?? new Map();
      tables.set(item.entity, t);
      const id = String(item.payload.id);
      if (item.op === 'delete') t.delete(id);
      else t.set(id, { ...(t.get(id) ?? {}), ...item.payload });
    },
  };
  return { transport, tables, calls, uploads, fail: (e: SyncError | null) => { failWith = e; } };
}

describe('backoffDelay', () => {
  it('doubles from 2 s and caps at 5 minutes', () => {
    expect([1, 2, 3, 4].map(backoffDelay)).toEqual([2000, 4000, 8000, 16000]);
    expect(backoffDelay(20)).toBe(BACKOFF_CAP_MS);
  });
});

describe('toSyncError', () => {
  it('treats 4xx as permanent, except 408 and 429', () => {
    expect(toSyncError({ message: 'rls' }, 403).kind).toBe('permanent');
    expect(toSyncError({ message: 'bad' }, 400).kind).toBe('permanent');
    expect(toSyncError({ message: 'slow' }, 429).kind).toBe('transient');
    expect(toSyncError({ message: 'timeout' }, 408).kind).toBe('transient');
  });
  it('treats 5xx and network errors as transient', () => {
    expect(toSyncError({ message: 'boom' }, 503).kind).toBe('transient');
    expect(toSyncError(new TypeError('Network request failed')).kind).toBe('transient');
  });
});

describe('enqueue', () => {
  it('rejects an invalid payload so nothing bad is queued', async () => {
    const store = new MemoryOutboxStore();
    await expect(enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ shift_count: 3 }) }, { id: 'o1' }))
      .rejects.toThrow();
    expect((await store.counts()).pending).toBe(0);
  });

  it('allows partial payloads for updates', async () => {
    const store = new MemoryOutboxStore();
    await enqueue(store, { entity: 'site_stages', op: 'update', payload: { id: 'stg-1', status: 'Completed' } }, { id: 'o1' });
    expect((await store.counts()).pending).toBe(1);
  });
});

describe('flushOutbox', () => {
  it('sends items oldest first and empties the queue', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ id: 'b' }) }, { id: 'o2', now: 20 });
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ id: 'a', labour_id: 'lab-2' }) }, { id: 'o1', now: 10 });
    const r = await flushOutbox(store, srv.transport, () => 100);
    expect(r).toEqual({ done: 2, failed: 0, retrying: 0, stoppedEarly: false });
    expect(srv.calls.map((c) => c.payload.id)).toEqual(['a', 'b']);
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it('is idempotent: replaying the same item leaves one row', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance() }, { id: 'o1', now: 1 });
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ shift_count: 1.5, wage_for_day: 1200 }) }, { id: 'o2', now: 2 });
    await flushOutbox(store, srv.transport, () => 10);
    const rows = srv.tables.get('attendance')!;
    expect(rows.size).toBe(1);
    expect(rows.get('att-1')).toMatchObject({ shift_count: 1.5, wage_for_day: 1200 });
  });

  it('keeps a 4xx item as failed and carries on with the rest', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'advances', op: 'upsert', payload: { id: 'adv-1', org_id: 'o', user_id: 'u', labour_id: 'l', date: '2026-11-27', amount: 500, payment_mode: 'Cash' } }, { id: 'o1', now: 1 });
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance() }, { id: 'o2', now: 2 });

    const apply = srv.transport.apply;
    srv.transport.apply = async (item) => {
      if (item.entity === 'advances') throw new SyncError('new row violates row-level security policy', 'permanent', 403);
      return apply(item);
    };
    const r = await flushOutbox(store, srv.transport, () => 10);
    expect(r).toMatchObject({ done: 1, failed: 1 });
    const failed = await store.listFailed();
    expect(failed).toHaveLength(1);
    expect(failed[0].last_error).toMatch(/row-level security/);
  });

  it('stops on a network error and schedules a backed-off retry', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance() }, { id: 'o1', now: 1 });
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ id: 'att-2', labour_id: 'lab-2' }) }, { id: 'o2', now: 2 });
    srv.fail(new SyncError('Network request failed', 'transient'));

    const r = await flushOutbox(store, srv.transport, () => 1000);
    expect(r).toMatchObject({ done: 0, retrying: 1, stoppedEarly: true });
    expect(srv.calls).toHaveLength(1); // the second item did not overtake the first
    expect((await store.listQueue()).map((i) => i.next_attempt_at)).toEqual([3000, 2]); // o1 waits 2 s

    srv.fail(null);
    const again = await flushOutbox(store, srv.transport, () => 3000);
    expect(again.done).toBe(2);
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  describe('while an earlier write waits for its retry', () => {
    /** o1 fails once at t=0, so it isn't due again until t=2000. */
    async function withWaiting(payload: Record<string, unknown>) {
      const store = new MemoryOutboxStore();
      const srv = fakeServer();
      await enqueue(store, { entity: 'attendance', op: 'upsert', payload }, { id: 'o1', now: 0 });
      srv.fail(new SyncError('Network request failed', 'transient'));
      await flushOutbox(store, srv.transport, () => 0);
      srv.fail(null);
      srv.calls.length = 0;
      return { store, srv };
    }

    it('a newer edit of the same row waits, so the old one cannot overwrite it', async () => {
      const { store, srv } = await withWaiting(attendance());
      await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ shift_count: 0.5, wage_for_day: 400 }) }, { id: 'o2', now: 100 });
      await flushOutbox(store, srv.transport, () => 100);
      expect(srv.calls).toHaveLength(0);
      await flushOutbox(store, srv.transport, () => 2000);
      expect(srv.calls.map((c) => c.id)).toEqual(['o1', 'o2']);
      expect(srv.tables.get('attendance')!.get('att-1')).toMatchObject({ shift_count: 0.5, wage_for_day: 400 });
    });

    it('a delete waits too, so the row does not come back', async () => {
      const { store, srv } = await withWaiting(attendance());
      await enqueue(store, { entity: 'attendance', op: 'delete', payload: { id: 'att-1' } }, { id: 'o2', now: 100 });
      await flushOutbox(store, srv.transport, () => 100);
      await flushOutbox(store, srv.transport, () => 2000);
      expect(srv.tables.get('attendance')!.size).toBe(0);
    });

    it('a new row for the same worker and day waits, and so does what follows it', async () => {
      const { store, srv } = await withWaiting(attendance());
      await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ id: 'att-2' }) }, { id: 'o2', now: 100 });
      await enqueue(store, { entity: 'attendance', op: 'delete', payload: { id: 'att-2' } }, { id: 'o3', now: 101 });
      await flushOutbox(store, srv.transport, () => 200);
      expect(srv.calls).toHaveLength(0);
    });

    it('unrelated entries go ahead', async () => {
      const { store, srv } = await withWaiting(attendance());
      await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ id: 'att-9', labour_id: 'lab-9' }) }, { id: 'o2', now: 100 });
      await flushOutbox(store, srv.transport, () => 100);
      expect(srv.calls.map((c) => c.id)).toEqual(['o2']);
    });

    it('an entry that points at the waiting row waits for it', async () => {
      const store = new MemoryOutboxStore();
      const srv = fakeServer();
      await enqueue(store, { entity: 'new_sites', op: 'upsert', payload: { id: 'site-7' } }, { id: 'o1', now: 0 });
      srv.fail(new SyncError('503', 'transient', 503));
      await flushOutbox(store, srv.transport, () => 0);
      srv.fail(null);
      srv.calls.length = 0;
      await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ site_id: 'site-7' }) }, { id: 'o2', now: 100 });
      await flushOutbox(store, srv.transport, () => 100);
      expect(srv.calls).toHaveLength(0);
    });
  });

  it('drops an older failed write once a newer one of the same row is in, so Retry cannot undo it', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance() }, { id: 'o1', now: 1 });
    srv.fail(new SyncError('bad', 'permanent', 400));
    await flushOutbox(store, srv.transport, () => 10);
    srv.fail(null);
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance({ shift_count: 0.5 }) }, { id: 'o2', now: 20 });
    await flushOutbox(store, srv.transport, () => 20);
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it('keeps a failed write that holds something the newer one did not', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance() }, { id: 'o1', now: 1 });
    srv.fail(new SyncError('bad', 'permanent', 400));
    await flushOutbox(store, srv.transport, () => 10);
    srv.fail(null);
    await enqueue(store, { entity: 'attendance', op: 'update', payload: { id: 'att-1', notes: 'late' } }, { id: 'o2', now: 20 });
    await flushOutbox(store, srv.transport, () => 20);
    expect((await store.counts()).failed).toBe(1);
  });

  it('uploads the photo first, then writes the row with the storage path', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, {
      entity: 'site_photos', op: 'upsert',
      payload: { id: 'ph-1', org_id: 'org-1', user_id: 'u', site_id: 's', photo_url: 'pending', taken_at: '2026-11-27T10:00:00Z' },
      file: { uri: 'file:///x.jpg', bucket: 'site-photos', path: 'org-1/s/ph-1.jpg', field: 'photo_url' },
    }, { id: 'o1', now: 1 });
    await flushOutbox(store, srv.transport, () => 10);
    expect(srv.uploads).toEqual(['org-1/s/ph-1.jpg']);
    expect(srv.tables.get('site_photos')!.get('ph-1')).toMatchObject({ photo_url: 'org-1/s/ph-1.jpg' });
  });

  it('does not re-upload a photo when only the row write failed', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, {
      entity: 'site_photos', op: 'upsert',
      payload: { id: 'ph-1', org_id: 'org-1', user_id: 'u', site_id: 's', photo_url: 'pending', taken_at: '2026-11-27T10:00:00Z' },
      file: { uri: 'file:///x.jpg', bucket: 'site-photos', path: 'org-1/s/ph-1.jpg', field: 'photo_url' },
    }, { id: 'o1', now: 1 });
    srv.fail(new SyncError('503', 'transient', 503));
    await flushOutbox(store, srv.transport, () => 10);
    srv.fail(null);
    await flushOutbox(store, srv.transport, () => 10_000);
    expect(srv.uploads).toHaveLength(1);
  });

  it('a failed item can be retried after review', async () => {
    const store = new MemoryOutboxStore();
    const srv = fakeServer();
    await enqueue(store, { entity: 'attendance', op: 'upsert', payload: attendance() }, { id: 'o1', now: 1 });
    srv.fail(new SyncError('bad', 'permanent', 400));
    await flushOutbox(store, srv.transport, () => 10);
    expect((await store.counts()).failed).toBe(1);
    srv.fail(null);
    await store.requeue('o1', 20);
    await flushOutbox(store, srv.transport, () => 20);
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });
});
