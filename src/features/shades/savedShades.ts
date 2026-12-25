import { useCallback } from 'react';
import { accountStore } from '@/data/accountStore';

/**
 * Shades saved per site, kept on this phone (the web keeps its shade book in the
 * browser too; there is no database table for it yet). key: site id, or "any".
 */
type Saved = Record<string, string[]>;

const { read, write, use: useStored } = accountStore<Saved>('paintpro.savedShades.v1', (saved) => saved ?? {});

export function toggleSaved(saved: Saved, siteKey: string, shadeId: string): Saved {
  const list = saved[siteKey] ?? [];
  return { ...saved, [siteKey]: list.includes(shadeId) ? list.filter((x) => x !== shadeId) : [...list, shadeId] };
}

export function useSavedShades() {
  const saved = useStored();
  const toggle = useCallback((siteKey: string, shadeId: string) => write(toggleSaved(read(), siteKey, shadeId)), []);
  return { saved, toggle };
}
