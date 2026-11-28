/**
 * Role rules from guide §8, matching the web app and RLS. RLS is the real
 * guard; this only hides what a role can't use.
 */
export type Role = 'Contractor' | 'Supervisor';

export const capabilities = [
  'sites.viewAll',
  'sites.manage',
  'attendance.mark',
  'crew.plan',
  'field.add', // materials, expenses, photos, equipment events
  'painters.view',
  'painters.manage', // add / edit / delete, wages
  'advances.view',
  'advances.give',
  'payroll.view',
  'payroll.disburse',
  'clientPayments.manage',
  'invoices.view',
  'profitability.view',
  'bank.view',
  'engineers.view',
  'team.manage',
  'business.settings',
] as const;

export type Capability = (typeof capabilities)[number];

const supervisorCan: ReadonlySet<Capability> = new Set<Capability>([
  'attendance.mark',
  'crew.plan',
  'field.add',
  'painters.view',
  'advances.view',
  // Guide §11.5: advances are a cash handout at site. Decide with the business
  // whether supervisors may give them; until then they only view.
]);

export function can(role: Role | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  if (role === 'Contractor') return true;
  return supervisorCan.has(capability);
}

/**
 * Site visibility. In the web app an empty assigned_site_ids means "all sites,
 * including ones added later" (teamService.hasAllSites).
 */
export function canSeeSite(role: Role | null | undefined, assignedSiteIds: string[] | null | undefined, siteId: string): boolean {
  if (role === 'Contractor') return true;
  if (role !== 'Supervisor') return false;
  if (!assignedSiteIds || assignedSiteIds.length === 0) return true;
  return assignedSiteIds.includes(siteId);
}

export function filterVisibleSites<T extends { id: string }>(
  role: Role | null | undefined,
  assignedSiteIds: string[] | null | undefined,
  sites: T[],
): T[] {
  return sites.filter((s) => canSeeSite(role, assignedSiteIds, s.id));
}
