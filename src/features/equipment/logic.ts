/** Equipment: summary, list filters and transfer rules, as in PaintPro-Web storage.ts. */
import { format } from 'date-fns';
import type { Database } from '@shared/types/database';

type T = Database['public']['Tables'];
export type EquipmentRow = T['equipment_items']['Row'];
export type TransferRow = T['equipment_transfers']['Row'];
export type CheckRow = T['equipment_check_events']['Row'];

export const needsCare = (e: EquipmentRow) =>
  e.status === 'Under Maintenance' || e.condition_status === 'Needs Repair' || e.condition_status === 'Damaged / Missing Parts';

export function equipmentSummary(items: EquipmentRow[]) {
  const live = items.filter((e) => e.status !== 'Decommissioned');
  return {
    total: live.length,
    atSites: live.filter((e) => e.status === 'Deployed').length,
    inDepot: live.filter((e) => e.status === 'Available').length,
    moving: live.filter((e) => e.status === 'In-Transit').length,
    needsCare: live.filter(needsCare).length,
    value: live.reduce((s, e) => s + Number(e.purchase_cost || 0), 0),
  };
}

export type EquipFilter = 'all' | 'site' | 'depot' | 'moving' | 'care';
export function filterEquipment(items: EquipmentRow[], f: EquipFilter) {
  return items.filter((e) => e.status !== 'Decommissioned').filter((e) =>
    f === 'all' ? true : f === 'site' ? e.status === 'Deployed' : f === 'depot' ? e.status === 'Available'
    : f === 'moving' ? e.status === 'In-Transit' : needsCare(e))
    .sort((a, b) => a.equipment_code.localeCompare(b.equipment_code));
}

/** Chip on each row (canvas: At site / Moving / Needs repair / Available). */
export function equipmentChip(e: EquipmentRow): { label: string; tone: 'acc' | 'warn' | 'bad' | 'ok' | 'mute' } {
  if (e.condition_status === 'Needs Repair' || e.condition_status === 'Damaged / Missing Parts') return { label: 'Needs repair', tone: 'bad' };
  if (e.status === 'Under Maintenance') return { label: 'In service', tone: 'bad' };
  if (e.status === 'In-Transit') return { label: 'Moving', tone: 'warn' };
  if (e.status === 'Deployed') return { label: 'At site', tone: 'acc' };
  if (e.status === 'Available') return { label: 'Available', tone: 'ok' };
  return { label: e.status, tone: 'mute' };
}

export function whereLine(e: EquipmentRow, openTransfer?: TransferRow | null) {
  if (e.status === 'In-Transit' && openTransfer) {
    return `On the way to ${openTransfer.to_site_name ?? (openTransfer.to_location_type === 'Warehouse' ? 'depot' : openTransfer.to_location_type)}${openTransfer.transported_by_name ? ` · ${openTransfer.transported_by_name}` : ''}`;
  }
  const place = e.current_location_type === 'Site' ? e.current_site_name ?? 'Site' : e.current_location_type === 'Warehouse' ? 'Depot' : e.current_location_type;
  const extra = e.assigned_to_labour_name ? ` · with ${e.assigned_to_labour_name}` : needsCare(e) && e.notes ? ` · ${e.notes}` : '';
  return `${place}${extra}`;
}

export function transferType(from: string, to: string) {
  if (from === 'Site' && to === 'Site') return 'Site to Site' as const;
  if (from === 'Warehouse' && to === 'Site') return 'Warehouse to Site' as const;
  if (from === 'Site' && to === 'Warehouse') return 'Site to Warehouse' as const;
  if (to === 'Maintenance / Service Center') return 'Site to Maintenance' as const;
  return 'Maintenance to Warehouse/Site' as const;
}

/** Item state after dispatch (web recordEquipmentTransfer) */
export function stateAfterDispatch(e: EquipmentRow, condition: string, now: string) {
  return {
    id: e.id, status: 'In-Transit' as const, current_location_type: 'In-Transit' as const, current_site_id: null, current_site_name: null,
    assigned_to_labour_id: null, assigned_to_labour_name: null, condition_status: condition, last_transfer_date: now, last_inspected_date: e.last_inspected_date,
  };
}

/** Item state after receipt (web completeEquipmentTransfer) */
export function stateAfterReceipt(e: EquipmentRow, t: TransferRow, condition: string, now: string) {
  return {
    id: e.id,
    status: t.to_location_type === 'Site' ? ('Deployed' as const) : t.to_location_type === 'Warehouse' ? ('Available' as const) : ('Under Maintenance' as const),
    current_location_type: t.to_location_type, current_site_id: t.to_site_id, current_site_name: t.to_site_name,
    assigned_to_labour_id: t.assigned_recipient_labour_id, assigned_to_labour_name: t.assigned_recipient_name,
    condition_status: condition, last_transfer_date: now, last_inspected_date: e.last_inspected_date,
  };
}

export const openTransferFor = (transfers: TransferRow[], equipmentId: string) =>
  transfers.filter((t) => t.equipment_id === equipmentId && t.status === 'In-Transit').sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;

export type HistoryItem = { at: string; title: string; detail: string };
/**
 * A saved clock time as 24-hour "HH:mm". Mobile saves "20:05"; the web saves "08:05 PM";
 * older rows may have seconds or nothing. Anything unreadable becomes midnight.
 */
export function clockTime(t: string | null | undefined): string {
  const m = /^\s*(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([ap]\.?m\.?)?\s*$/i.exec(t ?? '');
  if (!m) return '00:00';
  let h = Number(m[1]);
  const min = Number(m[2]);
  const half = m[3]?.[0].toLowerCase();
  if (half === 'p' && h < 12) h += 12;
  if (half === 'a' && h === 12) h = 0;
  if (h > 23 || min > 59) return '00:00';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** "24 Dec, 20:05" for a history line; the raw text when it isn't a readable date. */
export function historyWhen(at: string): string {
  const d = new Date(at.length > 10 ? at.replace(' ', 'T') : `${at}T00:00`);
  if (Number.isNaN(d.getTime())) return at;
  return format(d, 'd MMM, HH:mm');
}

/** A stored timestamp as local "yyyy-MM-ddTHH:mm", so it sorts with the date + clock rows; raw text if unreadable. */
function localStamp(ts: string): string {
  const d = new Date(ts.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? ts : format(d, "yyyy-MM-dd'T'HH:mm");
}

export function equipmentHistory(equipmentId: string, transfers: TransferRow[], checks: CheckRow[]): HistoryItem[] {
  return [
    ...transfers.filter((t) => t.equipment_id === equipmentId).flatMap((t) => [
      { at: `${t.transfer_date}T${clockTime(t.transfer_time)}`, title: `Sent from ${t.from_site_name ?? (t.from_location_type === 'Warehouse' ? 'depot' : t.from_location_type)}`,
        detail: `to ${t.to_site_name ?? t.to_location_type}${t.dispatched_by_name ? ` · by ${t.dispatched_by_name}` : ''} · ${t.condition_on_dispatch}` },
      ...(t.received_at ? [{ at: localStamp(t.received_at), title: `Received at ${t.to_site_name ?? t.to_location_type}`,
        detail: `${t.received_by_name ?? ''}${t.condition_on_receipt ? ` · ${t.condition_on_receipt}` : ''}${t.receipt_notes ? ` · ${t.receipt_notes}` : ''}` }] : []),
    ]),
    ...checks.filter((c) => c.equipment_id === equipmentId).map((c) => ({
      at: `${c.date}T${clockTime(c.time)}`, title: c.event_type, detail: `${c.condition}${c.site_name ? ` · ${c.site_name}` : ''}${c.issues_reported ? ` · ${c.issues_reported}` : ''}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}
