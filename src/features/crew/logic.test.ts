import { applyCrewOps, buildGrid, copyWeekOps, projectCrew, projectDaysOps, setCellOps, siteLetters, totalsBySite, weekDates } from './logic';
import type { CrewRow } from '@/features/attendance/register';

const crew = (id: string, labour: string, date: string, site: string, shift = 1): CrewRow => ({
  id, labour_id: labour, date, site_id: site, shift_count: shift, notes: null, org_id: 'o', user_id: 'u', created_at: '', updated_at: '',
});
const ctx = { orgId: 'o', ownerUserId: 'owner', newId: (() => { let n = 0; return () => `new${++n}`; })() };
const thisWeek = weekDates(new Date('2026-11-30T12:00:00'));
const lastWeek = weekDates(new Date('2026-11-23T12:00:00'));

describe('crew grid', () => {
  it('week dates run Monday to Sunday', () => {
    expect(thisWeek[0]).toBe('2026-11-30');
    expect(thisWeek[6]).toBe('2026-12-06');
  });
  it('letters are unique per site', () => {
    const m = siteLetters([{ id: '1', site_name: 'Kumar Residence' }, { id: '2', site_name: 'Kannan Villa' }, { id: '3', site_name: 'Velan' }]);
    expect([...m.values()]).toEqual(['K', 'KA', 'V']);
  });
  it('builds cells per painter per day', () => {
    const g = buildGrid([crew('1', 'a', '2026-11-30', 'kumar'), crew('2', 'a', '2026-12-01', 'velan', 0.5)], ['a', 'b'], thisWeek);
    expect(g.get('a')![0]).toMatchObject({ siteId: 'kumar', shift: 1 });
    expect(g.get('a')![1]).toMatchObject({ siteId: 'velan', shift: 0.5 });
    expect(g.get('b')!.every((c) => c === null)).toBe(true);
  });
});

describe('setCellOps', () => {
  const rows = [crew('1', 'a', '2026-11-30', 'kumar'), crew('2', 'a', '2026-11-30', 'velan')];
  it('choosing a site replaces the other sites that day, reusing the matching row', () => {
    const ops = setCellOps(rows, 'a', '2026-11-30', { siteId: 'kumar', shift: 1 }, ctx);
    expect(ops).toEqual([{ op: 'delete', id: '2', date: '2026-11-30' }]);
  });
  it('changing the shift upserts the same row', () => {
    const ops = setCellOps([rows[0]], 'a', '2026-11-30', { siteId: 'kumar', shift: 1.5 }, ctx);
    expect(ops).toEqual([expect.objectContaining({ op: 'upsert', row: expect.objectContaining({ id: '1', shift_count: 1.5 }) })]);
  });
  it('off clears the day', () => {
    expect(setCellOps(rows, 'a', '2026-11-30', null, ctx).filter((o) => o.op === 'delete')).toHaveLength(2);
  });
});

describe('copyWeekOps', () => {
  it('copies to the same weekday and keeps cells already planned', () => {
    const from = [crew('1', 'a', '2026-11-23', 'kumar'), crew('2', 'b', '2026-11-24', 'velan'), crew('3', 'gone', '2026-11-23', 'kumar')];
    const to = [crew('9', 'a', '2026-11-30', 'velan')];
    const ops = copyWeekOps(from, lastWeek, to, thisWeek, new Set(['a', 'b']), ctx);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ op: 'upsert', row: { labour_id: 'b', date: '2026-12-01', site_id: 'velan', user_id: 'owner' } });
    const after = applyCrewOps(to, ops, 'now');
    expect(totalsBySite(after, thisWeek, new Set(['a', 'b']))).toEqual({ total: 2, by: new Map([['velan', 2]]) });
  });
});

describe('project crew', () => {
  const ctx = { orgId: 'org', ownerUserId: 'u', newId: (() => { let i = 0; return () => `n${++i}`; })() };
  const r = (id: string, labour_id: string, site_id: string, date: string) =>
    ({ id, labour_id, site_id, date, shift_count: 1, org_id: 'org', user_id: 'u', notes: null, created_at: '', updated_at: '' });
  const rows = [r('a', 'p1', 'S1', '2026-12-14'), r('b', 'p1', 'S2', '2026-12-15'), r('c', 'p2', 'S1', '2026-12-15')];
  const days = ['2026-12-14', '2026-12-15', '2026-12-16'];

  it('lists who is on a project and which days', () => {
    const crew = projectCrew(rows, 'S1', days);
    expect([...crew.keys()].sort()).toEqual(['p1', 'p2']);
    expect([...crew.get('p1')!]).toEqual(['2026-12-14']);
  });

  it('puts a painter on the project, moving them off another project that day', () => {
    const after = applyCrewOps(rows, projectDaysOps(rows, 'p1', 'S1', days, true, ctx), 'now');
    const p1 = after.filter((x) => x.labour_id === 'p1').map((x) => `${x.date}:${x.site_id}`).sort();
    expect(p1).toEqual(['2026-12-14:S1', '2026-12-15:S1', '2026-12-16:S1']);
  });

  it('takes a painter off only this project', () => {
    const ops = projectDaysOps(rows, 'p1', 'S2', days, false, ctx);
    expect(ops).toEqual([{ op: 'delete', id: 'b', date: '2026-12-15' }]);
  });
});
