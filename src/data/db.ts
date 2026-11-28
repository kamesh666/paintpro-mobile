import * as SQLite from 'expo-sqlite';

/**
 * On-device SQLite: the offline write queue and per-table pull cursors.
 * Bump SCHEMA_VERSION and add a step to MIGRATIONS for every change.
 */
const SCHEMA_VERSION = 1;

const MIGRATIONS: Record<number, string> = {
  1: `
    create table if not exists outbox (
      id              text primary key,
      entity          text not null,
      op              text not null,
      payload         text not null,
      file            text,
      created_at      integer not null,
      attempts        integer not null default 0,
      next_attempt_at integer not null default 0,
      last_error      text,
      status          text not null default 'pending'
    );
    create index if not exists outbox_due_idx on outbox (status, next_attempt_at, created_at);

    create table if not exists sync_state (
      table_name     text primary key,
      last_pulled_at text not null
    );
  `,
};

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('paintpro.db');
      await db.execAsync('pragma journal_mode = wal;');
      const row = await db.getFirstAsync<{ user_version: number }>('pragma user_version');
      let version = row?.user_version ?? 0;
      while (version < SCHEMA_VERSION) {
        version += 1;
        await db.withTransactionAsync(async () => {
          await db.execAsync(MIGRATIONS[version]);
        });
        await db.execAsync(`pragma user_version = ${version}`);
      }
      return db;
    })();
  }
  return dbPromise;
}

/** Wipes local data on sign-out so the next account never sees it. */
export async function clearLocalData() {
  const db = await getDb();
  await db.execAsync('delete from outbox; delete from sync_state;');
}
