import { supabase } from '../supabase';
import { toSyncError } from './engine';
import type { OutboxFile, OutboxItem, SyncTransport } from './types';

/** Tables whose upsert key isn't `id`. daily_reports: one per site per day, as the web saves it. */
const CONFLICT: Record<string, string> = { daily_reports: 'site_id,date' };

// The outbox writes to tables by name, so it uses an untyped view of the client.
// Payloads are validated by the zod schemas before they are queued.
const db = supabase as unknown as {
  from: (t: string) => any;
  rpc: (fn: string, args: Record<string, unknown>) => any;
};

async function check(res: { error: unknown; status?: number }) {
  if (res.error) throw toSyncError(res.error, res.status);
}

export const supabaseTransport: SyncTransport = {
  async uploadFile(file: OutboxFile) {
    const body = await (await fetch(file.uri)).arrayBuffer();
    const res = await supabase.storage
      .from(file.bucket)
      .upload(file.path, body, { upsert: true, contentType: 'image/jpeg' });
    if (res.error) {
      const status = Number((res.error as { statusCode?: string }).statusCode) || undefined;
      throw toSyncError(res.error, status);
    }
    if (file.store === 'public') return supabase.storage.from(file.bucket).getPublicUrl(res.data.path).data.publicUrl;
    return res.data.path;
  },

  async apply(item: OutboxItem) {
    const { payload } = item;
    switch (item.op) {
      case 'upsert':
        return check(await db.from(item.entity).upsert(payload, { onConflict: CONFLICT[item.entity] ?? 'id' }));
      case 'update': {
        const { id, ...changes } = payload;
        return check(await db.from(item.entity).update(changes).eq('id', id));
      }
      case 'delete':
        return check(await db.from(item.entity).delete().eq('id', payload.id));
      case 'rpc':
        return check(await db.rpc(item.entity, payload));
    }
  },
};
