import type { Database } from '@shared/types/database';
import type { Role } from './permissions';

type Tables = Database['public']['Tables'];
export type OrganizationRow = Tables['organizations']['Row'];
export type ProfileRow = Tables['profiles']['Row'];
export type MemberRow = Tables['organization_members']['Row'];

export type Workspace = {
  userId: string;
  email: string;
  role: Role;
  orgId: string;
  org: OrganizationRow | null;
  profile: ProfileRow | null;
  member: MemberRow | null;
  /** Empty = all sites (web convention). Always empty for contractors. */
  assignedSiteIds: string[];
  displayName: string;
};

/**
 * Decide who the signed-in user is from database rows alone (no localStorage):
 * 1. owns an organization → Contractor
 * 2. active organization_members row (by user id, else e-mail) → that role
 * 3. otherwise → no workspace yet (needs business setup)
 * Mirrors AuthContext.reconcileCloudProfile in the web app.
 */
export function resolveWorkspace(input: {
  userId: string;
  email: string;
  ownedOrg: OrganizationRow | null;
  membership: MemberRow | null;
  memberOrg: OrganizationRow | null;
  profile: ProfileRow | null;
}): Workspace | null {
  const { userId, email, ownedOrg, membership, memberOrg, profile } = input;
  const nameFallback = profile?.full_name || membership?.name || email.split('@')[0] || 'You';

  if (ownedOrg) {
    return {
      userId, email, role: 'Contractor', orgId: ownedOrg.id, org: ownedOrg, profile,
      member: null, assignedSiteIds: [], displayName: nameFallback,
    };
  }
  if (membership && membership.is_active) {
    const role: Role = membership.role === 'Contractor' ? 'Contractor' : 'Supervisor';
    return {
      userId, email, role, orgId: membership.org_id, org: memberOrg, profile, member: membership,
      assignedSiteIds: role === 'Supervisor' ? membership.assigned_site_ids ?? [] : [],
      displayName: membership.name || nameFallback,
    };
  }
  return null;
}

/** Same org id and code format as the web app (AuthContext.buildContractorWorkspace). */
export function buildOrgCode(name: string, rand: number = Math.floor(100 + Math.random() * 900)): string {
  const stem = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'PAINT';
  return `ORG-${stem}-${rand}`;
}

export const orgIdFor = (userId: string) => `org-${userId}`;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
