/**
 * Site figures, pure. calculateSiteProfitability and the material summary are
 * ports of PaintPro-Web storage.ts (same rules, arrays in, no storage).
 */
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import type { Database } from '@shared/types/database';
import type { AttendanceRow } from '@/features/attendance/register';

type T = Database['public']['Tables'];
export type SiteRow = T['sites']['Row'];
export type MaterialRow = T['materials']['Row'];
export type ExpenseRow = T['site_expenses']['Row'];
export type StageRow = T['site_stages']['Row'];
export type ClientPaymentRow = T['client_payments']['Row'];
export type TradePlanRow = T['site_trade_stage_plans']['Row'];
export type PhotoRow = T['site_photos']['Row'] & {
  // Added by migration 20261127100100; absent until it is applied.
  stage_category?: 'Before' | 'During' | 'After';
  is_starred?: boolean;
  location_tag?: string | null;
};

export const BILLING = {
  contractor: 'Contractor Expense',
  reimbursed: 'Client-Reimbursed Material',
  supplied: 'Client-Supplied Material',
} as const;

export type SiteMoney = {
  labour: number;
  shifts: number;
  contractorMaterial: number;
  pettyCash: number;
  /** labour + contractor material + petty cash (web: what counts against the budget). */
  spent: number;
  budget: number;
  usedPct: number; // spent / budget, 0 when no budget
  received: number;
  /** Contract: budget left (web trueNetProfit). Labour-based: shifts × client rate − costs. */
  expectedProfit: number;
  billing: number; // contract: budget; labour-based: shifts × client rate
  health: 'good' | 'warning' | 'critical';
};

export function siteMoney(site: SiteRow, attendance: AttendanceRow[], materials: MaterialRow[], expenses: ExpenseRow[], payments: ClientPaymentRow[]): SiteMoney {
  const att = attendance.filter((a) => a.site_id === site.id && !a.is_casual_work);
  const labour = att.reduce((s, a) => s + Number(a.wage_for_day || 0), 0);
  const shifts = att.reduce((s, a) => s + Number(a.shift_count || 0), 0);
  const contractorMaterial = materials.filter((m) => m.site_id === site.id && m.billing_status === BILLING.contractor)
    .reduce((s, m) => s + Number(m.total_cost || 0), 0);
  const pettyCash = expenses.filter((e) => e.site_id === site.id).reduce((s, e) => s + Number(e.amount || 0), 0);
  const spent = labour + contractorMaterial + pettyCash;
  const budget = Number(site.total_budget || 0);
  const received = payments.filter((p) => p.site_id === site.id).reduce((s, p) => s + Number(p.amount || 0), 0);

  let billing: number, expectedProfit: number, health: SiteMoney['health'] = 'good';
  if (site.site_type === 'Labour-Based') {
    billing = shifts * Number(site.client_rate_per_shift || 0);
    expectedProfit = billing - spent;
    const marginPct = billing > 0 ? Math.round((expectedProfit / billing) * 100) : 0;
    const due = Math.max(0, billing - received);
    if (expectedProfit < 0 || (billing > 0 && due > billing * 0.7)) health = 'critical';
    else if (marginPct < 15 && billing > 0) health = 'warning';
  } else {
    billing = budget;
    expectedProfit = Math.max(0, budget - spent);
    const marginPct = budget > 0 ? Math.round((expectedProfit / budget) * 100) : 0;
    if (expectedProfit === 0 || spent > budget) health = 'critical';
    else if (marginPct < 15 && budget > 0) health = 'warning';
  }

  return {
    labour, shifts, contractorMaterial, pettyCash, spent, budget, received, expectedProfit, billing, health,
    usedPct: budget > 0 ? Math.round((spent / budget) * 100) : 0,
  };
}

export const barTone = (pct: number) => (pct >= 100 ? 'bad' : pct >= 85 ? 'warn' : 'acc');

export function materialSummary(materials: MaterialRow[]) {
  let total = 0, contractor = 0, toClaim = 0, claimed = 0, supplied = 0, toClaimCount = 0;
  for (const m of materials) {
    const c = Number(m.total_cost || 0);
    total += c;
    if (m.billing_status === BILLING.contractor) contractor += c;
    else if (m.billing_status === BILLING.reimbursed) {
      if (m.is_reimbursed) claimed += c;
      else { toClaim += c; toClaimCount += 1; }
    } else if (m.billing_status === BILLING.supplied) supplied += c;
  }
  return { total, contractor, toClaim, claimed, supplied, toClaimCount };
}

export function materialStatus(m: MaterialRow): { label: string; tone: 'warn' | 'ok' | 'mute' } {
  if (m.billing_status === BILLING.reimbursed) return m.is_reimbursed ? { label: 'Claimed', tone: 'ok' } : { label: 'To claim', tone: 'warn' };
  if (m.billing_status === BILLING.supplied) return { label: 'Client gave', tone: 'mute' };
  return { label: 'In budget', tone: 'mute' };
}

/** Shifts per Mon–Sun week for the last `weeks` weeks, oldest first. */
export function weeklyShifts(attendance: AttendanceRow[], siteId: string, today: string, weeks = 4) {
  const thisMonday = startOfWeek(parseISO(today), { weekStartsOn: 1 });
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(thisMonday, -7 * (weeks - 1 - i));
    const from = format(start, 'yyyy-MM-dd');
    const to = format(addDays(start, 6), 'yyyy-MM-dd');
    const shifts = attendance.filter((a) => a.site_id === siteId && !a.is_casual_work && a.date >= from && a.date <= to)
      .reduce((s, a) => s + Number(a.shift_count), 0);
    return { from, label: i === weeks - 1 ? 'This wk' : format(start, 'd MMM'), shifts };
  });
}

export type FeedItem = { kind: 'attendance' | 'material' | 'expense'; date: string; text: string; sort: string };

/** "Latest" list on the site overview: attendance days, materials, expenses, newest first. */
export function latestFeed(siteId: string, attendance: AttendanceRow[], materials: MaterialRow[], expenses: ExpenseRow[], limit = 5): FeedItem[] {
  const days = new Map<string, { painters: number; shifts: number }>();
  for (const a of attendance) {
    if (a.site_id !== siteId || a.is_casual_work || a.shift_count <= 0) continue;
    const d = days.get(a.date) ?? { painters: 0, shifts: 0 };
    days.set(a.date, { painters: d.painters + 1, shifts: d.shifts + Number(a.shift_count) });
  }
  const items: FeedItem[] = [
    ...[...days.entries()].map(([date, d]) => ({ kind: 'attendance' as const, date, sort: `${date}T23`, text: `${d.painters} ${d.painters === 1 ? 'painter' : 'painters'} · ${d.shifts} shifts` })),
    ...materials.filter((m) => m.site_id === siteId).map((m) => ({ kind: 'material' as const, date: m.dispatch_date, sort: `${m.dispatch_date}T${m.created_at}`, text: `${m.item_name} ${m.quantity} ${m.unit}` })),
    ...expenses.filter((e) => e.site_id === siteId).map((e) => ({ kind: 'expense' as const, date: e.date, sort: `${e.date}T${e.created_at}`, text: e.item_description })),
  ];
  return items.sort((a, b) => b.sort.localeCompare(a.sort)).slice(0, limit);
}

/** Stage chip/dot state for the Stages list (canvas: Done / Working / over pace / Not started). */
export function stageView(stage: StageRow, consumed: number) {
  const done = stage.status === 'Completed';
  const working = stage.status === 'In Progress';
  const target = Number(stage.target_shifts) || 0;
  const over = !done && target > 0 && consumed > target * 0.95;
  return {
    done, working, over,
    pct: target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0,
    label: done ? 'Done' : working ? (over ? 'Over pace' : 'Working') : 'Not started',
    tone: done ? ('ok' as const) : working ? (over ? ('warn' as const) : ('acc' as const)) : ('mute' as const),
  };
}

export const EXPENSE_CATEGORIES = [
  { value: 'Tea_Snacks', label: 'Tea and food' },
  { value: 'Transport_Auto', label: 'Transport' },
  { value: 'Hardware_Sundries', label: 'Tools' },
  { value: 'Scaffolding_Rent', label: 'Scaffolding' },
  { value: 'Machinery_Fuel', label: 'Fuel' },
  { value: 'Waste_Removal', label: 'Waste' },
  { value: 'Miscellaneous', label: 'Other' },
] as const;
export const expenseLabel = (v: string) => EXPENSE_CATEGORIES.find((c) => c.value === v)?.label ?? v.replace(/_/g, ' ');

export const MATERIAL_CATEGORIES = ['Putty', 'Primer', 'Interior Emulsion', 'Exterior Emulsion', 'Enamel', 'Texture', 'Waterproofing', 'Rollers & Brushes', 'Sandpaper', 'Other'] as const;
export const MATERIAL_UNITS = ['L', 'Kg', 'Nos', 'Pkt', 'Bag', 'Box', 'Rolls', 'Sheets'] as const;
