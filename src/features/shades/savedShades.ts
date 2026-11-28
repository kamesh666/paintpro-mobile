import { useCallback, useEffect, useState } from 'react';
import Storage from 'expo-sqlite/kv-store';

/**
 * Shades saved per site, kept on this phone (the web keeps its shade book in the
 * browser too; there is no database table for it yet). key: site id, or "any".
 */
const KEY = 'paintpro.savedShades.v1';
type Saved = Record<string, string[]>;

let memory: Saved | null = null;
const listeners = new Set<(s: Saved) => void>();

function read(): Saved {
  if (memory) return memory;
  try { memory = JSON.parse(Storage.getItemSync(KEY) ?? '{}') as Saved; } catch { memory = {}; }
  return memory!;
}
function write(next: Saved) {
  memory = next;
  Storage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l(next));
}

export function toggleSaved(saved: Saved, siteKey: string, shadeId: string): Saved {
  const list = saved[siteKey] ?? [];
  return { ...saved, [siteKey]: list.includes(shadeId) ? list.filter((x) => x !== shadeId) : [...list, shadeId] };
}

export function useSavedShades() {
  const [saved, setSaved] = useState<Saved>(read);
  useEffect(() => { listeners.add(setSaved); return () => { listeners.delete(setSaved); }; }, []);
  const toggle = useCallback((siteKey: string, shadeId: string) => write(toggleSaved(read(), siteKey, shadeId)), []);
  return { saved, toggle };
}
