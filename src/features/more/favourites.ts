import { useCallback, useEffect, useState } from 'react';
import Storage from '@/data/kvStore';

export const MAX_PINS = 4;
export type FavState = { pins: string[]; opens: Record<string, number> };

/**
 * Tools for the row at the top of More: the ones you pinned; until you pin any, the ones you
 * open most (opened at least twice). Only tools you can use (`available`), in pin or use order.
 */
export function favourites(s: FavState, available: string[], max = MAX_PINS): { keys: string[]; mode: 'pinned' | 'used' | 'none' } {
  const ok = new Set(available);
  const pinned = s.pins.filter((k) => ok.has(k)).slice(0, max);
  if (pinned.length) return { keys: pinned, mode: 'pinned' };
  const used = Object.entries(s.opens).filter(([k, n]) => ok.has(k) && n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([k]) => k);
  return used.length ? { keys: used, mode: 'used' } : { keys: [], mode: 'none' };
}

/** Pin or unpin. Pinning a fifth tool drops the oldest pin. */
export function togglePin(pins: string[], key: string, max = MAX_PINS): string[] {
  return pins.includes(key) ? pins.filter((k) => k !== key) : [...pins, key].slice(-max);
}

// --- Kept on this phone ---
const KEY = 'paintpro.moreFavourites.v1';
let state: FavState | null = null;
const listeners = new Set<(s: FavState) => void>();
function read(): FavState {
  if (state) return state;
  try { state = { pins: [], opens: {}, ...(JSON.parse(Storage.getItemSync(KEY) ?? '{}') as Partial<FavState>) }; } catch { state = { pins: [], opens: {} }; }
  return state!;
}
function write(next: FavState) {
  state = next;
  Storage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l(next));
}

export function useFavourites() {
  const [s, setS] = useState<FavState>(read);
  useEffect(() => { listeners.add(setS); return () => { listeners.delete(setS); }; }, []);
  const toggle = useCallback((key: string) => write({ ...read(), pins: togglePin(read().pins, key) }), []);
  const setPins = useCallback((pins: string[]) => write({ ...read(), pins }), []);
  const opened = useCallback((key: string) => { const cur = read(); write({ ...cur, opens: { ...cur.opens, [key]: (cur.opens[key] ?? 0) + 1 } }); }, []);
  return { state: s, toggle, setPins, opened };
}
