/**
 * Kits and sent material lists, kept on this phone (no database table for them yet).
 * Starts with the Exterior repaint kit from the paper list.
 */
import { useCallback, useEffect, useState } from 'react';
import Storage from '@/data/kvStore';
import { newId } from '@/data/ids';
import { STARTER_KIT, type Kit, type SentList } from './kits';

type Store = { kits: Kit[]; lists: SentList[] };
const KEY = 'paintpro.materialKits.v1';
let memory: Store | null = null;
const listeners = new Set<(s: Store) => void>();

function read(): Store {
  if (memory) return memory;
  try {
    const raw = Storage.getItemSync(KEY);
    memory = raw ? { kits: [], lists: [], ...(JSON.parse(raw) as Partial<Store>) } : { kits: [STARTER_KIT], lists: [] };
  } catch {
    memory = { kits: [STARTER_KIT], lists: [] };
  }
  return memory!;
}

function write(next: Store) {
  memory = next;
  Storage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l(next));
}

export function useKits() {
  const [store, setStore] = useState<Store>(read);
  useEffect(() => { listeners.add(setStore); return () => { listeners.delete(setStore); }; }, []);
  const update = useCallback((fn: (s: Store) => Store) => write(fn(read())), []);
  return {
    kits: store.kits,
    lists: store.lists,
    /** Adds a kit or replaces the one with the same id. */
    saveKit: useCallback((k: Kit) => update((s) => ({ ...s, kits: [k, ...s.kits.filter((x) => x.id !== k.id)] })), [update]),
    deleteKit: useCallback((id: string) => update((s) => ({ ...s, kits: s.kits.filter((x) => x.id !== id) })), [update]),
    addList: useCallback((l: Omit<SentList, 'id' | 'sentAt'>) => {
      const list: SentList = { ...l, id: newId('ml'), sentAt: new Date().toISOString() };
      update((s) => ({ ...s, lists: [list, ...s.lists].slice(0, 100) }));
      return list;
    }, [update]),
    markArrived: useCallback((listId: string, keys: string[]) => update((s) => ({
      ...s, lists: s.lists.map((l) => (l.id !== listId ? l : { ...l, lines: l.lines.map((x) => (keys.includes(x.key) ? { ...x, arrived: true } : x)) })),
    })), [update]),
    deleteList: useCallback((id: string) => update((s) => ({ ...s, lists: s.lists.filter((x) => x.id !== id) })), [update]),
  };
}
