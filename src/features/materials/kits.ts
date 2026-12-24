/**
 * Material lists: a saved kit (the usual items for a kind of job), sized to the job's area,
 * sent on WhatsApp, then ticked off into the project's Materials as it arrives.
 * Pure logic; storage is in kitStore.ts.
 */
import { format, parseISO } from 'date-fns';

export type KitUnit = 'L' | 'Kg' | 'Nos' | 'Set';
export const KIT_UNITS: KitUnit[] = ['L', 'Kg', 'Nos', 'Set'];

export type KitItem = {
  name: string; qty: number; unit: KitUnit;
  /** Grows with the job's area (paint, putty, primer); brushes, rollers and paper don't. */
  perArea: boolean;
  /** Category used when the item is added to a project's Materials. */
  category: string;
};

export type Kit = {
  id: string; name: string; items: KitItem[];
  /** The area the quantities are for; null means they are used as they are. */
  baseSqft: number | null;
  updatedAt: string;
};

/** One line of a list being written; `key` keeps rows stable while editing. */
export type ListLine = KitItem & { key: string };

export type SentList = {
  id: string; siteId: string; kitName: string; date: string; sqft: number | null; note: string;
  lines: (ListLine & { arrived: boolean })[];
  sentAt: string;
};

const item = (name: string, qty: number, unit: KitUnit, category: string, perArea = unit === 'L' || unit === 'Kg'): KitItem =>
  ({ name, qty, unit, perArea, category });

/** The exterior repaint list as written on paper (December 2026). */
export const STARTER_KIT: Kit = {
  id: 'kit_exterior', name: 'Exterior repaint', baseSqft: null, updatedAt: '2026-12-24T00:00:00.000Z',
  items: [
    item('Ext. Primer', 60, 'L', 'Primer'),
    item('Ext. Emulsion', 40, 'L', 'Exterior Emulsion'),
    item('Damp proof', 30, 'L', 'Waterproofing'),
    item('Crack paste', 5, 'Kg', 'Putty'),
    item('Birla putty', 10, 'Kg', 'Putty'),
    item('Golden brown', 3, 'L', 'Exterior Emulsion'),
    item('T. oil', 5, 'L', 'Other'),
    item('2" brush', 3, 'Nos', 'Rollers & Brushes'),
    item('4" brush', 3, 'Nos', 'Rollers & Brushes'),
    item('8" Ext. roller', 3, 'Nos', 'Rollers & Brushes'),
    item('Smoke grey', 4, 'L', 'Exterior Emulsion'),
    item('4" roller', 2, 'Set', 'Rollers & Brushes'),
    item('Black enamel', 1.5, 'L', 'Enamel'),
    item('Acrylic putty', 3, 'Kg', 'Putty'),
    item('180 emery paper', 10, 'Nos', 'Sandpaper'),
    item('150 emery paper', 10, 'Nos', 'Sandpaper'),
    item('Stick', 2, 'Nos', 'Other'),
    item('Waste', 0.25, 'Kg', 'Other', false),
  ],
};

/** Rounded up the way it is bought: ½ under 5, whole numbers above; counts are whole. */
export function packQty(q: number, unit: KitUnit): number {
  if (!(q > 0)) return 0;
  if (unit === 'Nos' || unit === 'Set') return Math.ceil(q - 1e-9);
  const step = q < 5 ? 0.5 : 1;
  return Math.ceil(q / step - 1e-9) * step;
}

/** The kit's lines for a job of `sqft`; per-area items scale when the kit has a base area. */
export function scaleKit(kit: Pick<Kit, 'items' | 'baseSqft'>, sqft: number | null): ListLine[] {
  const factor = kit.baseSqft && sqft && sqft > 0 ? sqft / kit.baseSqft : 1;
  return kit.items.map((it, i) => ({
    ...it, key: `${i}-${it.name}`,
    qty: it.perArea && factor !== 1 ? packQty(it.qty * factor, it.unit) : it.qty,
  }));
}

/** A written list saved back as a kit, for the area it was written for. */
export function linesToKit(lines: ListLine[], name: string, sqft: number | null, id: string, now: string): Kit {
  return {
    id, name: name.trim(), baseSqft: sqft && sqft > 0 ? sqft : null, updatedAt: now,
    items: lines.filter((l) => l.name.trim() && l.qty > 0).map(({ key: _key, ...it }) => ({ ...it, name: it.name.trim() })),
  };
}

const FRACTION: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };
/** 1.5 → "1½", 0.25 → "¼", 60 → "60". */
export function qtyText(q: number): string {
  const whole = Math.floor(q);
  const frac = FRACTION[String(Math.round((q - whole) * 100) / 100)];
  if (frac) return `${whole || ''}${frac}`;
  return String(Math.round(q * 100) / 100);
}
const unitText = (u: KitUnit, q: number) => (u === 'Nos' ? 'No' : u === 'Set' ? (q === 1 ? 'set' : 'sets') : u === 'L' ? 'L' : 'kg');

/** Numbered list for WhatsApp, the way it is written on paper. */
export function listText(o: { siteName: string; date: string; lines: KitItem[]; note?: string; by?: string | null; business?: string | null }): string {
  const lines = o.lines.filter((l) => l.name.trim() && l.qty > 0);
  const out = [`*Material list · ${o.siteName}*`, format(parseISO(o.date), 'EEEE, d MMM yyyy'), ''];
  lines.forEach((l, i) => out.push(`${i + 1}. ${l.name.trim()} - ${qtyText(l.qty)} ${unitText(l.unit, l.qty)}`));
  if (o.note?.trim()) out.push('', o.note.trim());
  const by = [o.by, o.business].filter(Boolean).join(' · ');
  if (by) out.push('', `— ${by}`);
  return out.join('\n');
}

/** Materials units: a set is counted as pieces. */
export const materialUnit = (u: KitUnit): 'L' | 'Kg' | 'Nos' => (u === 'Set' ? 'Nos' : u);
