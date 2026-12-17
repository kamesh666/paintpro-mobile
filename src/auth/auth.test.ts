import { can, canSeeSite, filterVisibleSites } from './permissions';
import { buildOrgCode, initials, resolveWorkspace, type MemberRow, type OrganizationRow } from './workspace';

const org: OrganizationRow = {
  id: 'org-u1', name: 'Sri Maha Painting Works', org_code: 'ORG-SRIMAHA-123', org_type: 'contractor', owner_id: 'u1',
  currency: '₹', phone_number: null, address: null, attendance_radius_m: 200, created_at: '2026-01-01', updated_at: '2026-01-01',
};
const member = (over: Partial<MemberRow> = {}): MemberRow => ({
  id: 'm1', org_id: 'org-u1', user_id: 'u2', name: 'Suresh S', email: 'suresh@x.com', role: 'Supervisor',
  phone_number: null, assigned_site_ids: ['s1', 's2'], is_active: true, created_at: '2026-01-01', ...over,
} as MemberRow);

describe('role rules (guide §8)', () => {
  it('contractor can do everything', () => {
    expect(can('Contractor', 'payroll.disburse')).toBe(true);
    expect(can('Contractor', 'bank.view')).toBe(true);
  });
  it('supervisor can do field work but not money or admin', () => {
    expect(can('Supervisor', 'attendance.mark')).toBe(true);
    expect(can('Supervisor', 'field.add')).toBe(true);
    expect(can('Supervisor', 'painters.view')).toBe(true);
    for (const c of ['painters.manage', 'payroll.view', 'payroll.disburse', 'clientPayments.manage', 'bank.view', 'engineers.view', 'team.manage'] as const) {
      expect(can('Supervisor', c)).toBe(false);
    }
  });
  it('no role can do nothing', () => {
    expect(can(null, 'attendance.mark')).toBe(false);
  });
});

describe('site visibility', () => {
  const sites = [{ id: 's1' }, { id: 's2' }, { id: 's3' }];
  it('supervisor sees only assigned sites', () => {
    expect(filterVisibleSites('Supervisor', ['s1', 's3'], sites).map((s) => s.id)).toEqual(['s1', 's3']);
  });
  it('empty assignment means all sites, as on the web', () => {
    expect(filterVisibleSites('Supervisor', [], sites)).toHaveLength(3);
    expect(canSeeSite('Supervisor', null, 's9')).toBe(true);
  });
  it('contractor sees all', () => {
    expect(filterVisibleSites('Contractor', ['s1'], sites)).toHaveLength(3);
  });
});

describe('resolveWorkspace', () => {
  const base = { userId: 'u1', email: 'owner@x.com', ownedOrg: null, membership: null, memberOrg: null, profile: null };

  it('org owner is a contractor', () => {
    const ws = resolveWorkspace({ ...base, ownedOrg: org });
    expect(ws).toMatchObject({ role: 'Contractor', orgId: 'org-u1', assignedSiteIds: [] });
  });
  it('an active supervisor membership gives the org and sites', () => {
    const ws = resolveWorkspace({ ...base, userId: 'u2', membership: member(), memberOrg: org });
    expect(ws).toMatchObject({ role: 'Supervisor', orgId: 'org-u1', assignedSiteIds: ['s1', 's2'], displayName: 'Suresh S' });
  });
  it('an inactive membership gives no workspace', () => {
    expect(resolveWorkspace({ ...base, membership: member({ is_active: false }) })).toBeNull();
  });
  it('no org and no invite needs setup', () => {
    expect(resolveWorkspace(base)).toBeNull();
  });
  it('ownership wins over a stray membership', () => {
    expect(resolveWorkspace({ ...base, ownedOrg: org, membership: member({ org_id: 'other' }) })?.orgId).toBe('org-u1');
  });
});

describe('helpers', () => {
  it('org code matches the web format', () => {
    expect(buildOrgCode('Sri Maha Painting', 482)).toBe('ORG-SRIMAHAP-482');
    expect(buildOrgCode('!!', 100)).toBe('ORG-PAINT-100');
  });
  it('initials', () => {
    expect(initials('Sri Maha Painting Works')).toBe('SM');
    expect(initials('kamesh')).toBe('KA');
  });
});
