import { buildSheet, checkinFor, describeEvent, filterSheet, periodRange, sheetHtml, sheetTotals, whenLabel, whoLabel, type HistoryRow, type Snapshot } from './sheet';
import type { AttendanceRow } from './register';
import type { CheckinRow } from './checkins';

const names = new Map([['l1', 'Kumar'], ['l2', 'Arul']]);
const sites = new Map([['s1', 'Villa'], ['s2', 'Shop']]);
const snap = (o: Partial<Snapshot> = {}): Snapshot => ({ site_id: 's1', site_name: 'Villa', casual: false, shifts: 1, wage: 800, notes: null, stage: null, ...o });
const row = (o: Partial<AttendanceRow> = {}) => ({ id: 'a1', labour_id: 'l1', date: '2026-12-25', site_id: 's1', is_casual_work: false, shift_count: 1, wage_for_day: 800, notes: null, work_stage_name: null, ...o }) as AttendanceRow;
const ev = (o: Partial<HistoryRow>): HistoryRow => ({
  id: 1, attendance_id: 'a1', labour_id: 'l1', labour_name: 'Kumar', date: '2026-12-25', action: 'added', changed_by: 'u2', changed_by_name: 'Ravi', changed_by_role: 'Supervisor',
  source: 'app', before: null, after: snap(), changed_at: '2026-12-25T09:05:00', ...o,
});
const byOwner = { changed_by: 'u1', changed_by_name: 'Boss', changed_by_role: 'Owner' as const };

describe('buildSheet', () => {
  it('shows who marked it and who changed it last', () => {
    const [l] = buildSheet([row({ shift_count: 0.5 })], [
      ev({ id: 3, action: 'changed', ...byOwner }), ev({}), ev({ id: 2, action: 'changed' }),
    ], names, sites);
    expect(l).toMatchObject({ name: 'Kumar', place: 'Villa', shifts: 0.5, removed: false });
    expect(l.marked?.changed_by_name).toBe('Ravi');
    expect(l.updated?.changed_by_name).toBe('Boss');
    expect(l.events.map((e) => e.id)).toEqual([1, 2, 3]);
  });
  it('does not guess who marked entries from before history started', () => {
    expect(buildSheet([row()], [], names, sites)[0]).toMatchObject({ marked: null, updated: null });
    const [l] = buildSheet([row()], [ev({ action: 'changed', ...byOwner })], names, sites);
    expect(l.marked).toBeNull();
    expect(l.updated?.changed_by_name).toBe('Boss');
  });
  it('keeps removed entries, and joins one removed then marked again', () => {
    const gone = [ev({}), ev({ id: 2, action: 'removed', before: snap(), after: null, ...byOwner })];
    expect(buildSheet([], gone, names, sites)).toMatchObject([{ removed: true, place: 'Villa', name: 'Kumar' }]);
    const again = buildSheet([row({ id: 'a2' })], [...gone, ev({ id: 3, attendance_id: 'a2' })], names, sites);
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ removed: false, updated: { id: 3 } });
  });
  it('falls back to saved names, and sorts newest day first', () => {
    const lines = buildSheet([row({ labour_id: 'l9', date: '2026-12-24' }), row(), row({ id: 'a3', labour_id: 'l2', site_id: null, is_casual_work: true })],
      [ev({ labour_id: 'l9', labour_name: 'Old Mani', date: '2026-12-24' })], names, sites);
    expect(lines.map((l) => l.name)).toEqual(['Arul', 'Kumar', 'Old Mani']);
    expect(lines[0].place).toBe('Casual work');
  });
});

it('filters by who, by change and by project', () => {
  const lines = buildSheet([row(), row({ id: 'a2', labour_id: 'l2', site_id: 's2' })], [
    ev({}), ev({ id: 2, action: 'changed', ...byOwner }), ev({ id: 3, labour_id: 'l2', attendance_id: 'a2' }),
    ev({ id: 4, labour_id: 'l3', labour_name: 'Mani', action: 'removed', before: snap(), after: null }),
  ], names, sites);
  const pick = (f: Parameters<typeof filterSheet>[1], s: string | null = null) => filterSheet(lines, f, s).map((l) => l.name);
  expect(pick('all')).toEqual(['Arul', 'Kumar', 'Mani']);
  expect(pick('owner')).toEqual(['Kumar']);
  expect(pick('supervisor')).toEqual(['Arul', 'Kumar', 'Mani']);
  expect(pick('changed')).toEqual(['Kumar']);
  expect(pick('removed')).toEqual(['Mani']);
  expect(pick('all', 's2')).toEqual(['Arul']);
  expect(sheetTotals(lines)).toEqual({ entries: 2, shifts: 2, wages: 1600, changed: 1, removed: 1 });
});

it('says what changed', () => {
  expect(describeEvent(ev({ action: 'changed', before: snap(), after: snap({ site_id: 's2', shifts: 0.5, wage: 400 }) }), sites)).toEqual(['Project: Villa → Shop', 'Shifts: 1 → 0.5', 'Wage: ₹800 → ₹400']);
  expect(describeEvent(ev({ after: snap({ notes: 'Late' }) }), sites)).toEqual(['Villa · 1 shift · ₹800', 'Note: Late']);
});

it('labels who and when', () => {
  expect(whoLabel(ev({}))).toBe('Ravi (Supervisor)');
  expect(whoLabel(ev({ changed_by_role: 'System', changed_by_name: null }))).toBe('System');
  expect(whenLabel('2026-12-25T09:05:00', '2026-12-25')).toBe('9:05 AM');
  expect(whenLabel('2026-12-26T09:05:00', '2026-12-25')).toBe('26 Dec, 9:05 AM');
});

it('finds the check-in from the same save', () => {
  const c = (o: Partial<CheckinRow>) => ({ id: 'c', site_id: 's1', date: '2026-12-25', marked_by: 'u2', marked_at: '2026-12-25T09:05:10', ...o }) as CheckinRow;
  const list = [c({ id: 'late', marked_at: '2026-12-25T18:00:00' }), c({ id: 'hit' }), c({ id: 'other', marked_by: 'u1' })];
  expect(checkinFor(ev({}), list)?.id).toBe('hit');
  expect(checkinFor(ev({ after: snap({ site_id: 's2' }) }), list)).toBeNull();
});

it('works out day, week and month ranges', () => {
  const d = new Date(2026, 11, 25);
  expect(periodRange('day', d)).toMatchObject({ from: '2026-12-25', to: '2026-12-25' });
  expect(periodRange('week', d)).toMatchObject({ from: '2026-12-21', to: '2026-12-27' });
  expect(periodRange('month', d)).toEqual({ from: '2026-12-01', to: '2026-12-31', label: 'December 2026' });
});

it('makes a PDF page with names escaped', () => {
  const html = sheetHtml(buildSheet([row()], [ev({ changed_by_name: 'R<b>' })], names, sites), { business: 'Paint Co', periodLabel: 'Dec', scope: 'All' });
  expect(html).toContain('R&lt;b&gt; (Supervisor)');
  expect(html).toContain('Kumar');
});
