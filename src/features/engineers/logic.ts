/**
 * Engineers & builders portfolio (port of web getEngineerPortfolioSummary).
 * A site counts for an engineer when sites.engineer_builder_id points at them;
 * sites without a link fall back to the web's name match on the client name.
 * (The column is added by migration 20261127100100; until then only the name match works.
 * That missing column is why the web shows ₹0 totals.)
 */
import type { Database } from '@shared/types/database';
import type { AttendanceRow } from '@/features/attendance/register';
import type { ClientPaymentRow, SiteRow } from '@/features/sites/logic';

export type EngineerRow = Database['public']['Tables']['engineers_builders']['Row'];
type LinkedSite = SiteRow & { engineer_builder_id?: string | null };

export function linkedSites(e: EngineerRow, sites: LinkedSite[]): LinkedSite[] {
  const name = e.name.toLowerCase();
  const company = (e.company_name ?? '').toLowerCase();
  return sites.filter((s) => {
    if (s.engineer_builder_id) return s.engineer_builder_id === e.id;
    const client = (s.client_name ?? '').toLowerCase();
    return (!!name && client.includes(name)) || (!!company && client.includes(company));
  });
}

export function portfolio(e: EngineerRow, sites: LinkedSite[], attendance: AttendanceRow[], payments: ClientPaymentRow[]) {
  const rows = linkedSites(e, sites).map((s) => {
    const att = attendance.filter((a) => a.site_id === s.id);
    const shifts = att.reduce((x, a) => x + Number(a.shift_count || 0), 0);
    const value = s.site_type === 'Labour-Based' ? shifts * Number(s.client_rate_per_shift || 0) : Number(s.total_budget || 0);
    const received = payments.filter((p) => p.site_id === s.id).reduce((x, p) => x + Number(p.amount || 0), 0);
    return { site: s, shifts, value, received, due: Math.max(0, value - received) };
  });
  const value = rows.reduce((x, r) => x + r.value, 0);
  const rate = Number(e.commission_rate_percent || 0);
  return {
    rows, value,
    received: rows.reduce((x, r) => x + r.received, 0),
    due: rows.reduce((x, r) => x + r.due, 0),
    active: rows.filter((r) => r.site.status === 'Ongoing').length,
    commission: Math.round((value * rate) / 100),
  };
}
