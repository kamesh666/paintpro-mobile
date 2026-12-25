/**
 * Painting area in sq ft, the way a site is measured: rooms (four walls and ceiling, less
 * openings), exterior walls (less openings), doors, windows, grills and gates (width × height ×
 * a factor for both sides and edges), and any other surface. Openings are your own sizes.
 * toCategories turns it into an estimate's measured work, item by item.
 */
import type { MeasurementCategory, MeasurementItem } from '@shared/types';
import { newCategory } from '@/features/sites/estimate';
import { presetFor } from '@/features/estimates/presets';

export type SqftKind = 'room' | 'exterior' | 'door' | 'window' | 'grill' | 'gate' | 'other';

/** A gap in a wall that isn't painted: a door, a window, a ventilator, an arch… */
export type Opening = { id: string; label: string; w: number; h: number; count: number };

export type SqftItem = {
  id: string; kind: SqftKind; name: string;
  /** Room: length, width, height. Exterior: running length and height. Others: width and height. */
  l: number; w: number; h: number;
  count: number;
  /** Taken off a room's walls or an exterior wall. */
  openings: Opening[];
  ceiling: boolean;
  /** Doors, windows, grills, gates, other surfaces: area × this (both sides, edges, coats). */
  factor: number;
};

export const KIND_LABEL: Record<SqftKind, string> = {
  room: 'Room', exterior: 'Exterior wall', door: 'Door', window: 'Window', grill: 'Grill', gate: 'Gate', other: 'Custom surface',
};

/** Quick picks when adding an opening; any size can be typed. */
export const OPENING_PRESETS: Omit<Opening, 'id' | 'count'>[] = [
  { label: 'Door', w: 3, h: 7 }, { label: 'Window', w: 4, h: 4 }, { label: 'Ventilator', w: 2, h: 1.5 },
  { label: 'Main door', w: 3.5, h: 7 }, { label: 'French window', w: 6, h: 7 }, { label: 'Arch', w: 5, h: 7 },
];

/**
 * Factors for painting all over, from the usual IS 1200 measuring rules. They differ from
 * firm to firm, so each item's factor can be changed.
 */
export const FACTORS: Partial<Record<SqftKind, { label: string; value: number }[]>> = {
  door: [{ label: 'Flush', value: 2.4 }, { label: 'Panelled', value: 2.6 }, { label: 'One side', value: 1 }],
  window: [{ label: 'Glazed', value: 1.6 }, { label: 'Panelled', value: 2.6 }, { label: 'One side', value: 1 }],
  grill: [{ label: 'Grill', value: 1 }, { label: 'Heavy grill', value: 1.5 }, { label: 'Jaali', value: 2 }],
  gate: [{ label: 'Grill gate', value: 1 }, { label: 'Collapsible', value: 1.5 }, { label: 'Sheet, both sides', value: 2 }],
  other: [{ label: 'One side', value: 1 }, { label: 'Both sides', value: 2 }],
};

const DEFAULT_SIZE: Record<SqftKind, [number, number, number]> = {
  room: [12, 10, 10], exterior: [40, 10, 0], door: [3, 7, 0], window: [4, 4, 0], grill: [4, 4, 0], gate: [10, 6, 0], other: [10, 10, 0],
};

export const newOpening = (id: string, p: Omit<Opening, 'id' | 'count'> = OPENING_PRESETS[0]): Opening => ({ id, ...p, count: 1 });

export function newItem(kind: SqftKind, id: string, n: number): SqftItem {
  const [l, w, h] = DEFAULT_SIZE[kind];
  return {
    id, kind, name: `${KIND_LABEL[kind]} ${n}`, l, w, h, count: 1,
    openings: kind === 'room' ? [newOpening(`${id}-o1`, OPENING_PRESETS[0]), newOpening(`${id}-o2`, OPENING_PRESETS[1])] : [],
    ceiling: kind === 'room',
    factor: FACTORS[kind]?.[0].value ?? 1,
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const pos = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
const hasOpenings = (k: SqftKind) => k === 'room' || k === 'exterior';

/** Sq ft taken off one room or wall (before How many). */
export const openingArea = (it: Pick<SqftItem, 'openings'>) => r2(it.openings.reduce((s, o) => s + pos(o.w) * pos(o.h) * pos(o.count), 0));

export type ItemArea = { walls: number; ceiling: number; exterior: number; enamel: number; other: number; deducted: number; total: number };

export function itemArea(it: SqftItem): ItemArea {
  const count = pos(it.count);
  const z = { walls: 0, ceiling: 0, exterior: 0, enamel: 0, other: 0, deducted: 0 };
  let a = z;
  if (hasOpenings(it.kind)) {
    const gross = it.kind === 'room' ? 2 * (pos(it.l) + pos(it.w)) * pos(it.h) : pos(it.l) * pos(it.w);
    const off = Math.min(gross, openingArea(it));
    const net = (gross - off) * count;
    a = it.kind === 'room'
      ? { ...z, walls: net, ceiling: it.ceiling ? pos(it.l) * pos(it.w) * count : 0, deducted: off * count }
      : { ...z, exterior: net, deducted: off * count };
  } else {
    const area = pos(it.l) * pos(it.w) * count * pos(it.factor);
    a = it.kind === 'other' ? { ...z, other: area } : { ...z, enamel: area };
  }
  const out = { walls: r2(a.walls), ceiling: r2(a.ceiling), exterior: r2(a.exterior), enamel: r2(a.enamel), other: r2(a.other), deducted: r2(a.deducted) };
  return { ...out, total: r2(out.walls + out.ceiling + out.exterior + out.enamel + out.other) };
}

export type SqftTotals = {
  walls: number; ceiling: number; exterior: number; doorsWindows: number; grillsGates: number; other: number; total: number;
};

export function sqftTotals(items: SqftItem[]): SqftTotals {
  const t = { walls: 0, ceiling: 0, exterior: 0, doorsWindows: 0, grillsGates: 0, other: 0 };
  for (const it of items) {
    const a = itemArea(it);
    t.walls += a.walls; t.ceiling += a.ceiling; t.exterior += a.exterior; t.other += a.other;
    if (it.kind === 'door' || it.kind === 'window') t.doorsWindows += a.enamel;
    if (it.kind === 'grill' || it.kind === 'gate') t.grillsGates += a.enamel;
  }
  const o = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, r2(v)])) as Omit<SqftTotals, 'total'>;
  return { ...o, total: r2(o.walls + o.ceiling + o.exterior + o.doorsWindows + o.grillsGates + o.other) };
}

export const TOTAL_ROWS: [keyof Omit<SqftTotals, 'total'>, string][] = [
  ['walls', 'Interior walls'], ['ceiling', 'Ceiling'], ['exterior', 'Exterior walls'],
  ['doorsWindows', 'Doors & windows'], ['grillsGates', 'Grills & gates'], ['other', 'Other surfaces'],
];

const ft = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const openingsText = (it: SqftItem) => it.openings.filter((o) => pos(o.count) && pos(o.w) && pos(o.h))
  .map((o) => `${o.count > 1 ? `${o.count} × ` : ''}${o.label || 'opening'} ${ft(o.w)}×${ft(o.h)}`).join(', ');

/** One line per item, as it would be written in a measurement book. */
export function itemLine(it: SqftItem): string {
  const a = itemArea(it);
  const times = it.count > 1 ? ` × ${it.count}` : '';
  if (hasOpenings(it.kind)) {
    const off = openingArea(it);
    const less = off ? ` − ${ft(Math.min(off, a.deducted / (pos(it.count) || 1)))} (${openingsText(it)})` : '';
    if (it.kind === 'room') return `${it.name}: 2 × (${ft(it.l)} + ${ft(it.w)}) × ${ft(it.h)}${less}${times} = ${ft(a.walls)} sq ft walls${it.ceiling ? ` + ${ft(a.ceiling)} ceiling` : ''}`;
    return `${it.name}: ${ft(it.l)} × ${ft(it.w)}${less}${times} = ${ft(a.exterior)} sq ft`;
  }
  return `${it.name}: ${ft(it.l)} × ${ft(it.w)}${times} × ${ft(it.factor)} = ${ft(a.total)} sq ft`;
}

export function sqftSummary(items: SqftItem[], title = 'Measurement'): string {
  const t = sqftTotals(items);
  return [
    `*${title} · ${ft(t.total)} sq ft*`, '',
    ...items.map((it) => `• ${itemLine(it)}`), '',
    ...TOTAL_ROWS.filter(([k]) => t[k] > 0).map(([k, label]) => `${label}: ${ft(t[k])} sq ft`),
  ].join('\n');
}

// ---- Into an estimate --------------------------------------------------------------

/** Which kind of estimate work each surface goes under. */
const WORK_NAME = {
  walls: 'Interior painting', ceiling: 'Ceiling', exterior: 'Exterior painting',
  doorsWindows: 'Doors and windows', grillsGates: 'Grills and gates', other: 'Other surfaces',
} as const;

type Line = { work: keyof typeof WORK_NAME; item: Omit<MeasurementItem, 'id' | 'category_id' | 'net_sqft'> };

/** The measurement as estimate lines: each room's walls and ceiling, each wall, door, grill… */
export function estimateLines(items: SqftItem[]): Line[] {
  const out: Line[] = [];
  for (const it of items) {
    const qty = Math.max(1, Math.round(pos(it.count)) || 1);
    const name = it.name.trim() || KIND_LABEL[it.kind];
    if (it.kind === 'room') {
      const gross = 2 * (pos(it.l) + pos(it.w)) * pos(it.h);
      const off = Math.min(gross, openingArea(it));
      const notes = off ? `Less ${openingsText(it)}` : undefined;
      out.push({ work: 'walls', item: { name: `${name} walls`, length_ft: r2(2 * (pos(it.l) + pos(it.w))), height_ft: pos(it.h), quantity: qty, sides_multiplier: 1, deduction_sqft: r2(off * qty), notes } });
      if (it.ceiling) out.push({ work: 'ceiling', item: { name: `${name} ceiling`, length_ft: pos(it.l), height_ft: pos(it.w), quantity: qty, sides_multiplier: 1, deduction_sqft: 0 } });
    } else if (it.kind === 'exterior') {
      const off = Math.min(pos(it.l) * pos(it.w), openingArea(it));
      out.push({ work: 'exterior', item: { name, length_ft: pos(it.l), height_ft: pos(it.w), quantity: qty, sides_multiplier: 1, deduction_sqft: r2(off * qty), notes: off ? `Less ${openingsText(it)}` : undefined } });
    } else {
      const work = it.kind === 'door' || it.kind === 'window' ? 'doorsWindows' : it.kind === 'other' ? 'other' : 'grillsGates';
      out.push({ work, item: { name, length_ft: pos(it.l), height_ft: pos(it.w), quantity: qty, sides_multiplier: pos(it.factor) || 1, deduction_sqft: 0 } });
    }
  }
  return out;
}

/**
 * Adds the measurement to an estimate's work. Lines go into the matching room-by-room work
 * (Interior painting, Ceiling, …), which is made with the usual rate if it isn't there.
 * Work priced as one total area is left alone; the lines go in a "· measured" work beside it.
 */
export function addToCategories(existing: MeasurementCategory[], items: SqftItem[], makeId: (p: string) => string): MeasurementCategory[] {
  const cats = existing.map((c) => ({ ...c, items: [...(c.items ?? [])] }));
  for (const { work, item } of estimateLines(items)) {
    const base = WORK_NAME[work];
    let cat = cats.find((c) => c.name === base && c.mode === 'detailed') ?? cats.find((c) => c.name === `${base} · measured`);
    if (!cat) {
      const takenAsTotal = cats.some((c) => c.name === base);
      const p = presetFor(base);
      cat = { ...newCategory(takenAsTotal ? `${base} · measured` : base, makeId('cat')), mode: 'detailed', specification: p?.spec ?? '', rate_per_sqft: p?.rate ?? 0 };
      cats.push(cat);
    }
    cat.items.push({ ...item, id: makeId('item'), category_id: cat.id, net_sqft: 0 });
  }
  return cats;
}
