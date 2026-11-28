import { getDb } from './db';
import { supabase } from './supabase';

/**
 * Delta pull (guide §9): rows changed since the last pull, plus ids deleted
 * elsewhere. Needs `updated_at` and the `deleted_rows` log from
 * supabase/migrations/20261127100000_mobile_sync_columns.sql.
 * Until that migration is applied, `pullDelta` reports `unsupported` and the
 * caller should fall back to a plain full query.
 */
export type PullResult<T> =
  | { kind: 'delta'; upserts: T[]; deletedIds: string[]; cursor: string }
  | { kind: 'unsupported' };

const db = supabase as unknown as { from: (t: string) => any };

export async function pullDelta<T extends { updated_at: string }>(table: string, orgId: string): Promise<PullResult<T>> {
  const local = await getDb();
  const state = await local.getFirstAsync<{ last_pulled_at: string }>(
    'select last_pulled_at from sync_state where table_name = ?', table,
  );
  const since = state?.last_pulled_at ?? '1970-01-01T00:00:00Z';

  const changed = await db.from(table).select('*').eq('org_id', orgId).gt('updated_at', since).order('updated_at').limit(1000);
  if (changed.error) {
    if (changed.error.code === '42703') return { kind: 'unsupported' }; // column does not exist
    throw changed.error;
  }
  const deleted = await db.from('deleted_rows').select('row_id, deleted_at').eq('table_name', table).gt('deleted_at', since);
  if (deleted.error) {
    if (deleted.error.code === '42P01' || deleted.error.code === 'PGRST205') return { kind: 'unsupported' };
    throw deleted.error;
  }

  const rows = changed.data as T[];
  const cursor = [since, ...rows.map((r) => r.updated_at), ...deleted.data.map((d: { deleted_at: string }) => d.deleted_at)]
    .sort()
    .at(-1)!;
  return { kind: 'delta', upserts: rows, deletedIds: deleted.data.map((d: { row_id: string }) => d.row_id), cursor };
}

export async function savePullCursor(table: string, cursor: string) {
  const local = await getDb();
  await local.runAsync(
    'insert into sync_state (table_name, last_pulled_at) values (?, ?) on conflict(table_name) do update set last_pulled_at = excluded.last_pulled_at',
    table, cursor,
  );
}
