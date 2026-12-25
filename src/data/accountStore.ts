import { useSyncExternalStore } from 'react';
import Storage from '@/data/kvStore';

/**
 * Small things kept only on this phone, separately for each account. Phones get shared: the next
 * person to sign in must not see the last one's quotations, or print their bank details. Nothing
 * is deleted at sign-out, because for most of these the phone has the only copy; it is there
 * again when the same account signs back in.
 */
const KEYS = [
  'paintpro.businessExtras.v1', 'paintpro.quickEstimates.v1', 'paintpro.fieldLog.v1', 'paintpro.materialKits.v1',
  'paintpro.savedShades.v1', 'paintpro.moreFavourites.v1', 'paintpro.alertsSeen.v1', 'paintpro.recentSearches.v1',
  'paintpro.absences.v1',
] as const;
type AccountKey = (typeof KEYS)[number];

let account: string | null = null;
const keyFor = (key: AccountKey, userId: string) => `${key}.${userId}`;

/**
 * Called by AuthProvider before any signed-in screen shows. `wasSignedIn`: this account was already
 * signed in when the app opened, so data saved before accounts were kept apart is theirs. Otherwise
 * nobody knows whose it is, and it stays unread.
 */
export function setStorageAccount(userId: string | null, wasSignedIn = false) {
  account = userId;
  if (!userId || !wasSignedIn) return;
  for (const key of KEYS) {
    try {
      const old = Storage.getItemSync(key);
      if (old == null) continue;
      if (Storage.getItemSync(keyFor(key, userId)) == null) Storage.setItemSync(keyFor(key, userId), old);
      Storage.removeItemSync(key);
    } catch { /* tried again next launch */ }
  }
}

/** One stored value. `load` turns what was saved (null when nothing was) into a full value. */
export function accountStore<T>(key: AccountKey, load: (saved: T | null) => T) {
  let memory: { account: string | null; value: T } | null = null;
  const listeners = new Set<() => void>();

  function read(): T {
    if (memory?.account !== account || !memory) {
      let saved: T | null = null;
      try { saved = account ? (JSON.parse(Storage.getItemSync(keyFor(key, account)) ?? 'null') as T | null) : null; } catch { /* unreadable: start fresh */ }
      memory = { account, value: load(saved) };
    }
    return memory.value;
  }
  function write(value: T) {
    memory = { account, value };
    if (account) Storage.setItem(keyFor(key, account), JSON.stringify(value)).catch(() => {});
    listeners.forEach((l) => l());
  }
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  return { read, write, use: () => useSyncExternalStore(subscribe, read) };
}
