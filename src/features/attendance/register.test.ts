import {
  absentIdsOf, applyOps, buildDrafts, calcWage, clearMark, copyInto, diffForSave, isDirty, isUnmarked, markRest, setCustomWage, setDefaultPlace,
  setShift, setSite, setStage, summary, undoMarkRest,
  type AttendanceRow, type LabourRow, type Target,
} from './register';
import { withDay } from './absences';

jest.mock('@/data/accountStore', () => ({ accountStore: () => ({ read: () => ({}), write: () => {}, use: () => ({}) }) }));

const lab = (id: string, name: string, wage: number, over: Partial<LabourRow> = {}): LabourRow => ({
  id, name, daily_wage: wage, role: 'Painter', phone_number: '9', is_active: true, is_deleted: false, deleted_at: null,
  joined_date: '2026-01-01', notes: null, org_id: 'org', user_id: 'owner', created_at: '', updated_at: '', ...over,
});
const row = (over: Partial<AttendanceRow>): AttendanceRow => ({
  id: 'att-x', org_id: 'org', user_id: 'owner', labour_id: 'l1', date: '2026-11-27', site_id: 'kumar', shift_count: 1,
  wage_for_day: 800, is_casual_work: false, notes: null, created_at: '2026-11-27T08:00:00Z', stage_id: null,
  work_stage_id: null, work_stage_name: null, ...over,
});

const labours = [lab('l1', 'Murugan K', 950), lab('l2', 'Selvam R', 800), lab('l3', 'Ravi M', 600), lab('gone', 'Old', 700, { is_deleted: true })];
const kumar: Target = { kind: 'site', siteId: 'kumar' };
const ctx = { orgId: 'org', ownerUserId: 'owner', newId: () => 'att-new' };
const DATE = '2026-11-27';

describe('wages', () => {
  it('rounds daily wage × shifts like the web', () => {
    expect(calcWage(950, 1.5)).toBe(1425);
    expect(calcWage(833, 0.5)).toBe(417);
    expect(calcWage(800, 0)).toBe(0);
  });
});

describe('buildDrafts', () => {
  it('has every active painter, skips deleted ones, and loads saved rows', () => {
    const d = buildDrafts(labours, [row({ labour_id: 'l2', shift_count: 1.5, wage_for_day: 1200 })], kumar);
    expect(Object.keys(d).sort()).toEqual(['l1', 'l2', 'l3']);
    expect(d.l2).toMatchObject({ shift: 1.5, wage: 1200, siteId: 'kumar', customWage: false });
    expect(d.l1).toMatchObject({ shift: 0, saved: null });
  });
  it('detects a hand-edited wage', () => {
    const d = buildDrafts(labours, [row({ labour_id: 'l2', wage_for_day: 900 })], kumar);
    expect(d.l2.customWage).toBe(true);
  });
});

describe('marking', () => {
  it('sets wage from the shift and totals the whole day across sites', () => {
    let d = buildDrafts(labours, [], kumar);
    d = setShift(d, labours[0], 1.5);
    d = setShift(d, labours[1], 1);
    d = setSite(d, 'l2', 'velan');
    expect(summary(d)).toEqual({ present: 2, shifts: 2.5, wages: 1425 + 800, places: 2, unmarked: 1 });
  });

  it('a custom wage survives a shift change and is cleared by Absent', () => {
    let d = buildDrafts(labours, [], kumar);
    d = setShift(d, labours[1], 1);
    d = setCustomWage(d, 'l2', 950, 800);
    d = setShift(d, labours[1], 1.5);
    expect(d.l2.wage).toBe(950);
    d = setShift(d, labours[1], 0);
    d = setShift(d, labours[1], 1);
    expect(d.l2).toMatchObject({ wage: 800, customWage: false });
  });

  it('each painter keeps their own site: a shift change never moves them', () => {
    let d = buildDrafts(labours, [row({ id: 'a1', labour_id: 'l1', site_id: 'velan', wage_for_day: 950 })], kumar);
    d = setShift(d, labours[0], 1.5);
    expect(d.l1.siteId).toBe('velan');
    expect(diffForSave(d, DATE, ctx)).toEqual([expect.objectContaining({ row: expect.objectContaining({ id: 'a1', site_id: 'velan', shift_count: 1.5 }) })]);
  });

  it('changing a painter\'s site resets the stage; a stage is saved as stage_id', () => {
    let d = buildDrafts(labours, [], kumar);
    d = setShift(d, labours[0], 1);
    d = setStage(d, 'l1', 'stg-3');
    expect(diffForSave(d, DATE, ctx)[0]).toMatchObject({ row: { site_id: 'kumar', stage_id: 'stg-3' } });
    d = setSite(d, 'l1', 'velan');
    expect(d.l1.stageId).toBeNull();
    d = setSite(d, 'l1', null);
    expect(setStage(d, 'l1', 'stg-3').l1.stageId).toBeNull(); // casual work has no stage
  });

  it('a saved stage change is a change', () => {
    let d = buildDrafts(labours, [row({ labour_id: 'l2', stage_id: 'stg-1' })], kumar);
    expect(isDirty(d, DATE)).toBe(false);
    d = setStage(d, 'l2', 'stg-2');
    expect(diffForSave(d, DATE, ctx)[0]).toMatchObject({ row: { stage_id: 'stg-2' } });
  });

  it('the default site moves only painters not marked and not saved', () => {
    let d = buildDrafts(labours, [row({ labour_id: 'l2', site_id: 'velan' })], kumar);
    d = setShift(d, labours[0], 1);
    d = setDefaultPlace(d, { kind: 'site', siteId: 'raja' });
    expect([d.l1.siteId, d.l2.siteId, d.l3.siteId]).toEqual(['kumar', 'velan', 'raja']);
  });
});

describe('absent and not marked', () => {
  it('starts not marked, and keeps absences saved on this phone', () => {
    const d = buildDrafts(labours, [], kumar, ['l2']);
    expect([isUnmarked(d.l1), isUnmarked(d.l2)]).toEqual([true, false]);
    expect(summary(d).unmarked).toBe(2);
    expect(isDirty(d, DATE)).toBe(false);
  });

  it('a saved row wins over an absence on this phone', () => {
    const d = buildDrafts(labours, [row({ labour_id: 'l2' })], kumar, ['l2']);
    expect(d.l2).toMatchObject({ shift: 1, absent: false });
    expect(isDirty(d, DATE)).toBe(false);
  });

  it('marking only an absence can be saved, writes no row, and can be taken off', () => {
    let d = setShift(buildDrafts(labours, [], kumar), labours[0], 0);
    expect(isDirty(d, DATE)).toBe(true);
    expect(diffForSave(d, DATE, ctx)).toEqual([]);
    expect(absentIdsOf(d)).toEqual(['l1']);
    d = clearMark(d, 'l1');
    expect(isUnmarked(d.l1)).toBe(true);
    expect(isDirty(d, DATE)).toBe(false);
  });

  it('a present painter turned absent loses the row and is remembered', () => {
    const d = setShift(buildDrafts(labours, [row({ id: 'r', labour_id: 'l2' })], kumar), labours[1], 0);
    expect(diffForSave(d, DATE, ctx)).toEqual([{ op: 'delete', id: 'r', labourId: 'l2' }]);
    expect(absentIdsOf(d)).toEqual(['l2']);
  });

  it('copying leaves absent painters alone', () => {
    const d = setShift(buildDrafts(labours, [], kumar), labours[0], 0);
    const r = copyInto(d, labours, [{ labour_id: 'l1', shift_count: 1, site_id: 'kumar' }], new Set(['kumar']));
    expect(r.copied).toBe(0);
  });

  it('keeps the latest 60 days', () => {
    let all = {};
    for (let i = 0; i < 70; i++) all = withDay(all, new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), ['l1']);
    expect(Object.keys(all)).toHaveLength(60);
    expect(all).toHaveProperty('2026-03-11');
  });
});

describe('markRest', () => {
  it('marks only painters not marked, at the chosen site', () => {
    let d = buildDrafts(labours, [row({ labour_id: 'l2', shift_count: 1.5, wage_for_day: 1200 })], kumar);
    d = setShift(d, labours[0], 0);
    const r = markRest(d, labours, 1);
    expect(r.marked).toBe(1);
    expect(r.drafts.l3).toMatchObject({ shift: 1, wage: 600, siteId: 'kumar' });
    expect([r.drafts.l1.absent, r.drafts.l2.shift]).toEqual([true, 1.5]);
  });

  it('undo keeps painters changed since', () => {
    const before = buildDrafts(labours, [], kumar);
    const after = markRest(before, labours, 1).drafts;
    const now = setShift(after, labours[0], 2);
    const d = undoMarkRest(now, before, after);
    expect(d.l1.shift).toBe(2);
    expect([isUnmarked(d.l2), isUnmarked(d.l3)]).toEqual([true, true]);
  });
});

describe('copyInto', () => {
  it('copies every site the user can mark, with stages, and leaves painters already marked', () => {
    let d0 = buildDrafts(labours, [], kumar);
    d0 = setShift(d0, labours[2], 1);
    const { drafts, copied } = copyInto(d0, labours, [
      { labour_id: 'l1', shift_count: 1, site_id: 'velan', stage_id: 'stg-9' },
      { labour_id: 'l2', shift_count: 1.5, site_id: 'hidden' },
      { labour_id: 'l3', shift_count: 2, site_id: 'kumar' },
    ], new Set(['kumar', 'velan']));
    expect(copied).toBe(1);
    expect(drafts.l1).toMatchObject({ shift: 1, siteId: 'velan', stageId: 'stg-9' });
    expect(drafts.l2.shift).toBe(0);
    expect(drafts.l3.shift).toBe(1);
  });
});

describe('diffForSave', () => {
  it('writes nothing when nothing changed', () => {
    const d = buildDrafts(labours, [row({ labour_id: 'l2' })], kumar);
    expect(diffForSave(d, DATE, ctx)).toEqual([]);
    expect(isDirty(d, DATE)).toBe(false);
  });

  it('reuses the saved id, deletes painters turned absent, and new rows get the owner as user_id', () => {
    let d = buildDrafts(labours, [row({ id: 'keep', labour_id: 'l2' }), row({ id: 'drop', labour_id: 'l3', wage_for_day: 600 })], kumar);
    d = setShift(d, labours[1], 1.5);
    d = setShift(d, labours[2], 0);
    d = setShift(d, labours[0], 1);
    const ops = diffForSave(d, DATE, ctx);
    expect(ops).toHaveLength(3);
    expect(ops).toContainEqual({ op: 'delete', id: 'drop', labourId: 'l3' });
    expect(ops).toContainEqual(expect.objectContaining({ op: 'upsert', row: expect.objectContaining({ id: 'keep', shift_count: 1.5, wage_for_day: 1200 }) }));
    expect(ops).toContainEqual(expect.objectContaining({ op: 'upsert', row: expect.objectContaining({ id: 'att-new', user_id: 'owner', wage_for_day: 950 }) }));
  });

  it('casual work has no site', () => {
    const casual: Target = { kind: 'casual' };
    let d = buildDrafts(labours, [], casual);
    d = setShift(d, labours[0], 1);
    const [op] = diffForSave(d, DATE, ctx);
    expect(op).toMatchObject({ op: 'upsert', row: { site_id: null, is_casual_work: true } });
  });

  it('keeps the web\'s trade-plan stage only when the site is unchanged', () => {
    let d = buildDrafts(labours, [row({ id: 's', labour_id: 'l1', site_id: 'velan', work_stage_id: 'ws1', work_stage_name: 'Putty', wage_for_day: 950 })], kumar);
    d = setSite(d, 'l1', 'kumar');
    const [op] = diffForSave(d, DATE, ctx);
    expect(op).toMatchObject({ row: { work_stage_id: null, site_id: 'kumar' } });
  });
});

describe('applyOps', () => {
  it('updates the cached day so the screen reflects an offline save', () => {
    const saved = [row({ id: 'keep', labour_id: 'l2' }), row({ id: 'drop', labour_id: 'l3' })];
    let d = buildDrafts(labours, saved, kumar);
    d = setShift(d, labours[2], 0);
    d = setShift(d, labours[0], 2);
    const next = applyOps(saved, diffForSave(d, DATE, ctx), 'now');
    expect(next.map((r) => r.id).sort()).toEqual(['att-new', 'keep']);
    expect(buildDrafts(labours, next, kumar).l1.shift).toBe(2);
  });
});
