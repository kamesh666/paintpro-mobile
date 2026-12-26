import type { Attendance, Site, SiteExpense, SiteMaterialItem } from '@shared/types';
import { calculateAllSitesMaterialAlerts } from '@shared/utils/materialAlertUtils';
import { toWeb } from '@/features/today/summary';
import { materialSummary, type ExpenseRow, type MaterialRow, type SiteRow } from '@/features/sites/logic';
import type { AttendanceRow } from '@/features/attendance/register';
import { hasShade } from '@/features/shades/materialShade';

/** over: more than 10% over budget · slight: over by up to 10% · near: 85%+ used · ok · none: no budget set */
export type MaterialLevel = 'over' | 'slight' | 'near' | 'ok' | 'none';

export type SiteMaterialLine = {
  site: SiteRow;
  /** Site's material budget (saved estimate, or 35% of a contract's value, as on the web). */
  budget: number;
  /** What the contractor paid (client-reimbursed and client-supplied left out). */
  spent: number;
  /** Everything sent to site, whoever paid. */
  gross: number;
  toClaim: number;
  toClaimCount: number;
  bills: number;
  /** spent / budget × 100, or null with no budget. */
  pct: number | null;
  /** Amount over budget (0 when within). */
  over: number;
  level: MaterialLevel;
};

const ORDER: Record<MaterialLevel, number> = { over: 0, slight: 1, near: 2, ok: 3, none: 4 };

/** One line per site that has material or a budget, worst first. */
export function siteMaterialLines(sites: SiteRow[], materials: MaterialRow[], attendance: AttendanceRow[], expenses: ExpenseRow[]): SiteMaterialLine[] {
  const r = calculateAllSitesMaterialAlerts(toWeb<Site>(sites), toWeb<SiteMaterialItem>(materials), toWeb<Attendance>(attendance), toWeb<SiteExpense>(expenses));
  const byId = new Map(r.alerts.map((a) => [a.siteId, a]));
  const lines: SiteMaterialLine[] = [];
  for (const site of sites) {
    const a = byId.get(site.id);
    const own = materials.filter((m) => m.site_id === site.id);
    const sum = materialSummary(own);
    const budget = a?.estimatedMaterialBudget ?? 0;
    const spent = sum.contractor;
    if (!own.length && !budget) continue;
    const pct = budget > 0 ? (spent / budget) * 100 : null;
    const level: MaterialLevel = pct === null ? 'none' : pct > 110 ? 'over' : pct > 100 ? 'slight' : pct >= 85 ? 'near' : 'ok';
    lines.push({ site, budget, spent, gross: sum.total, toClaim: sum.toClaim, toClaimCount: sum.toClaimCount, bills: own.length, pct, over: budget > 0 ? Math.max(0, spent - budget) : 0, level });
  }
  return lines.sort((x, y) => ORDER[x.level] - ORDER[y.level] || (y.pct ?? 0) - (x.pct ?? 0) || y.gross - x.gross);
}

export const levelChip = (l: MaterialLevel, pct: number | null): { label: string; tone: 'bad' | 'warn' | 'ok' | 'mute' } =>
  l === 'over' ? { label: `${Math.round((pct ?? 0) - 100)}% over`, tone: 'bad' }
    : l === 'slight' ? { label: `${Math.max(1, Math.round((pct ?? 0) - 100))}% over`, tone: 'warn' }
      : l === 'near' ? { label: `${Math.round(pct ?? 0)}% used`, tone: 'warn' }
        : l === 'ok' ? { label: `${Math.round(pct ?? 0)}% used`, tone: 'ok' }
          : { label: 'No budget', tone: 'mute' };

export type ItemShade = { brand: string; shade_name: string | null; color_code: string | null; qty: number };

export type ItemTotal = {
  key: string; name: string; unit: string; category: string; brand: string;
  qty: number; cost: number; lastDate: string;
  /** Average paid per unit. */
  rate: number;
  sites: { siteId: string; qty: number; cost: number }[];
  /** Every shade it was bought in, most first. */
  shades: ItemShade[];
};

/** Materials across sites, added up by item and unit ("Wall putty 40 kg" in Bags), biggest spend first. */
export function itemTotals(materials: MaterialRow[]): ItemTotal[] {
  const m = new Map<string, ItemTotal & { bySite: Map<string, { qty: number; cost: number }>; byShade: Map<string, ItemShade> }>();
  for (const x of materials) {
    const name = x.item_name.trim().replace(/\s+/g, ' ');
    const key = `${name.toLowerCase()}|${x.unit.toLowerCase()}`;
    let t = m.get(key);
    if (!t) { t = { key, name, unit: x.unit, category: x.category, brand: x.brand, qty: 0, cost: 0, lastDate: x.dispatch_date, rate: 0, sites: [], shades: [], bySite: new Map(), byShade: new Map() }; m.set(key, t); }
    const qty = Number(x.quantity || 0), cost = Number(x.total_cost || 0);
    t.qty += qty; t.cost += cost;
    if (x.dispatch_date > t.lastDate) t.lastDate = x.dispatch_date;
    const s = t.bySite.get(x.site_id) ?? { qty: 0, cost: 0 };
    s.qty += qty; s.cost += cost; t.bySite.set(x.site_id, s);
    if (hasShade(x)) {
      const k = `${x.brand}|${(x.color_code?.trim() || x.shade_name?.trim() || '').toLowerCase().replace(/\s+/g, '')}`;
      const h = t.byShade.get(k) ?? { brand: x.brand, shade_name: x.shade_name, color_code: x.color_code, qty: 0 };
      h.qty += qty; t.byShade.set(k, h);
    }
  }
  return [...m.values()].map(({ bySite, byShade, ...t }) => ({
    ...t, qty: Math.round(t.qty * 100) / 100, rate: t.qty > 0 ? Math.round((t.cost / t.qty) * 100) / 100 : 0,
    sites: [...bySite.entries()].map(([siteId, v]) => ({ siteId, ...v })).sort((a, b) => b.cost - a.cost),
    shades: [...byShade.values()].map((h) => ({ ...h, qty: Math.round(h.qty * 100) / 100 })).sort((a, b) => b.qty - a.qty),
  })).sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name));
}
