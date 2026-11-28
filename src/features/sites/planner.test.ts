import { progressChange, riskView, stageChip, tradeGroups } from './planner';
import type { TradePlanRow } from './logic';

const plan = (over: Partial<TradePlanRow>): TradePlanRow => ({
  id: 'p', site_id: 's', trade_category: 'Interior Painting & Putty', stage_name: 'Putty', stage_order: 1, total_area_sqft: 1685,
  stage_weight_pct: 50, planned_sqft_per_shift: 500, allocated_stage_budget: 3000, target_shift_ceiling: 4, consumed_shifts: 0,
  consumed_wage: 0, progress_pct: 0, status: 'Pending', site_condition: 'New_Site', estimation_section_id: null, org_id: 'o', created_at: '', updated_at: '', ...over,
} as TradePlanRow);

describe('trade planner', () => {
  const plans = [
    plan({ id: 'a', stage_order: 2, stage_weight_pct: 30, progress_pct: 100, consumed_shifts: 3, target_shift_ceiling: 2, status: 'Completed' }),
    plan({ id: 'b', stage_order: 1, stage_weight_pct: 70, progress_pct: 50, consumed_shifts: 5, target_shift_ceiling: 4, consumed_wage: 3300 }),
    plan({ id: 'c', trade_category: 'Exterior', site_id: 's' }),
    plan({ id: 'x', site_id: 'other' }),
  ];
  it('groups by trade with weighted progress, in stage order', () => {
    const [interior, exterior] = tradeGroups(plans, 's', 660);
    expect(interior.stages.map((x) => x.plan.id)).toEqual(['b', 'a']);
    expect(interior.progress).toBe(Math.round((50 * 70 + 100 * 30) / 100));
    expect(interior).toMatchObject({ ceiling: 6, consumed: 8 });
    expect(exterior.trade).toBe('Exterior');
  });
  it('uses the shared risk rule: over the ceiling and not finished = profit bleed', () => {
    const [interior] = tradeGroups(plans, 's', 660);
    expect(riskView(interior.stages[0].risk.riskRating)).toEqual({ label: 'Over budget', tone: 'bad' });
    expect(interior.stages[0].risk.profitBleedAmount).toBe(660);
    // Finished but over its ceiling: the shared rule says Tight (no bleed); the chip says so plainly.
    expect(interior.stages[1].risk.riskRating).toBe('Tight');
    expect(stageChip('Completed', interior.stages[1].risk)).toEqual({ label: 'Done · over', tone: 'warn' });
    expect(stageChip('Pending', { riskRating: 'Optimal', isOverburn: false }).label).toBe('Not started');
  });
  it('progress drives status', () => {
    expect(progressChange(0).status).toBe('Pending');
    expect(progressChange(40)).toEqual({ progress_pct: 40, status: 'In_Progress' });
    expect(progressChange(120)).toEqual({ progress_pct: 100, status: 'Completed' });
  });
});
