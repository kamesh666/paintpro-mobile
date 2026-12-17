import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { enqueue, flushOutbox } from './outbox/engine';
import { getOutboxStore } from './outbox/store';
import { supabaseTransport } from './outbox/supabaseTransport';
import type { NewOutboxItem, OutboxItem } from './outbox/types';
import { uuid } from './ids';

export type SyncState = {
  online: boolean;
  syncing: boolean;
  pending: number;
  failed: number;
  lastSyncedAt: number | null;
};

export type SyncValue = SyncState & {
  /** Validate and queue one field write; sends right away when online. */
  queue: (item: NewOutboxItem) => Promise<OutboxItem>;
  /**
   * Validate all, then queue all, then send once. If any item is invalid,
   * nothing is queued.
   */
  queueMany: (items: NewOutboxItem[]) => Promise<OutboxItem[]>;
  syncNow: () => Promise<void>;
  listFailed: () => Promise<OutboxItem[]>;
  retry: (id: string) => Promise<void>;
  discard: (id: string) => Promise<void>;
};

const SyncContext = createContext<SyncValue | null>(null);
const FLUSH_EVERY_MS = 60_000;

export function SyncProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const queryClient = useQueryClient();
  const flushing = useRef(false);
  const rerun = useRef(false);
  const onlineRef = useRef(true);
  const [state, setState] = useState<SyncState>({ online: true, syncing: false, pending: 0, failed: 0, lastSyncedAt: null });

  const refreshCounts = useCallback(async () => {
    const c = await (await getOutboxStore()).counts();
    setState((s) => ({ ...s, ...c }));
  }, []);

  const syncNow = useCallback(async () => {
    if (!enabled) return;
    if (flushing.current) {
      rerun.current = true; // something was queued mid-flush: go again when this one ends
      return;
    }
    flushing.current = true;
    setState((s) => ({ ...s, syncing: true }));
    try {
      do {
        rerun.current = false;
        const r = await flushOutbox(await getOutboxStore(), supabaseTransport);
        if (r.done > 0) await queryClient.invalidateQueries();
        if (!r.stoppedEarly) setState((s) => ({ ...s, lastSyncedAt: Date.now() }));
        if (r.stoppedEarly) break;
      } while (rerun.current);
    } finally {
      flushing.current = false;
      setState((s) => ({ ...s, syncing: false }));
      await refreshCounts();
    }
  }, [enabled, queryClient, refreshCounts]);

  // Flush on start, on return to foreground, on reconnect and every 60 s while online.
  useEffect(() => {
    if (!enabled) return;
    refreshCounts();
    syncNow();
    const appSub = AppState.addEventListener('change', (s) => s === 'active' && syncNow());
    const netUnsub = NetInfo.addEventListener((n) => {
      const online = Boolean(n.isConnected && n.isInternetReachable !== false);
      const cameBack = online && !onlineRef.current;
      onlineRef.current = online;
      setState((s) => (s.online === online ? s : { ...s, online }));
      if (cameBack) syncNow();
    });
    const timer = setInterval(() => onlineRef.current && syncNow(), FLUSH_EVERY_MS);
    return () => {
      appSub.remove();
      netUnsub();
      clearInterval(timer);
    };
  }, [enabled, refreshCounts, syncNow]);

  const queueMany = useCallback(async (items: NewOutboxItem[]) => {
    const store = await getOutboxStore();
    // enqueue() validates each payload; roll back everything if one is invalid.
    const added: OutboxItem[] = [];
    try {
      for (const item of items) added.push(await enqueue(store, item, { id: uuid() }));
    } catch (e) {
      for (const a of added) await store.remove(a.id);
      throw e;
    }
    await refreshCounts();
    if (onlineRef.current) void syncNow();
    return added;
  }, [refreshCounts, syncNow]);

  const value = useMemo<SyncValue>(() => ({
    ...state,
    syncNow,
    queueMany,
    queue: async (item) => (await queueMany([item]))[0],
    listFailed: async () => (await getOutboxStore()).listFailed(),
    retry: async (id) => {
      await (await getOutboxStore()).requeue(id, Date.now());
      await syncNow();
    },
    discard: async (id) => {
      await (await getOutboxStore()).remove(id);
      await refreshCounts();
    },
  }), [queueMany, refreshCounts, state, syncNow]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside <SyncProvider>');
  return ctx;
}
