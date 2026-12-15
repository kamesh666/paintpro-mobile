import { useCallback, useEffect, useState } from 'react';
import Storage from '@/data/kvStore';
import { newId } from '@/data/ids';
import type { MeasurementCategory } from '@shared/types';
import { calculateMeasurementTotals } from '@/features/sites/estimate';

/**
 * Estimates for clients who aren't a project yet (More › Tools › Estimation).
 * Kept on this phone: site_measurements needs a site, so these don't go to the database.
 */
export type QuickEstimate = {
  id: string;
  /** Printed on the quotation, e.g. Q-261215-03. */
  number: string;
  client: string;
  phone: string;
  /** Where the work is: "3BHK, Anna Nagar". */
  place: string;
  categories: MeasurementCategory[];
  discount: number;
  tax: number;
  createdAt: string;
  updatedAt: string;
};

const KEY = 'paintpro.quickEstimates.v1';
let memory: QuickEstimate[] | null = null;
const listeners = new Set<(l: QuickEstimate[]) => void>();

function read(): QuickEstimate[] {
  if (memory) return memory;
  try { memory = JSON.parse(Storage.getItemSync(KEY) ?? '[]') as QuickEstimate[]; } catch { memory = []; }
  return memory!;
}

function write(next: QuickEstimate[]) {
  memory = next;
  Storage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l(next));
}

/** Next quote number for the day: Q-YYMMDD-01, -02 … */
export function nextQuoteNumber(existing: Pick<QuickEstimate, 'number'>[], now: Date): string {
  const day = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const prefix = `Q-${day}-`;
  const used = existing.filter((e) => e.number.startsWith(prefix)).map((e) => Number(e.number.slice(prefix.length)) || 0);
  return `${prefix}${String((used.length ? Math.max(...used) : 0) + 1).padStart(2, '0')}`;
}

export const quickTotals = (q: Pick<QuickEstimate, 'categories' | 'discount' | 'tax'>) =>
  calculateMeasurementTotals({ categories: q.categories, discount_amount: q.discount, tax_percent: q.tax });

export function useQuickEstimates() {
  const [list, setList] = useState<QuickEstimate[]>(read);
  useEffect(() => { listeners.add(setList); return () => { listeners.delete(setList); }; }, []);

  const create = useCallback((): QuickEstimate => {
    const now = new Date();
    const e: QuickEstimate = {
      id: newId('qe'), number: nextQuoteNumber(read(), now), client: '', phone: '', place: '',
      categories: [], discount: 0, tax: 18, createdAt: now.toISOString(), updatedAt: now.toISOString(),
    };
    write([e, ...read()]);
    return e;
  }, []);
  const save = useCallback((e: QuickEstimate) =>
    write(read().map((x) => (x.id === e.id ? { ...e, updatedAt: new Date().toISOString() } : x))), []);
  const remove = useCallback((id: string) => write(read().filter((x) => x.id !== id)), []);
  const duplicate = useCallback((id: string): QuickEstimate | null => {
    const src = read().find((x) => x.id === id);
    if (!src) return null;
    const now = new Date();
    const e = { ...src, id: newId('qe'), number: nextQuoteNumber(read(), now), createdAt: now.toISOString(), updatedAt: now.toISOString() };
    write([e, ...read()]);
    return e;
  }, []);

  return { list, create, save, remove, duplicate };
}
