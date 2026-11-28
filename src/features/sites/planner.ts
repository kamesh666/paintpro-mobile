/**
 * Trade Planner (site_trade_stage_plans), read the same way as the web's
 * useTradeShiftPlanner: stages grouped by trade, weighted progress, and the
 * shared evaluateStageRisk (Optimal / Tight / Profit Bleed Alert).
 */
import { computeBlendedWage, evaluateStageRisk } from '@shared/lib/calculators/trade-shift-planner';
import type { TradePlanRow } from './logic';

export type PlanStatus = 'Pending' | 'In_Progress' | 'Completed';
export const statusLabel = (s: string) => ({ Pending: 'Not started', In_Progress: 'Working', Completed: 'Done' } as Record<string, string>)[s] ?? s;

export type RiskTone = 'ok' | 'warn' | 'bad';
export const riskView = (r: string): { label: string; tone: RiskTone } =>
  r === 'Profit Bleed Alert' ? { label: 'Over budget', tone: 'bad' } : r === 'Tight' ? { label: 'Tight', tone: 'warn' } : { label: 'On track', tone: 'ok' };

/** Chip for one stage: finished stages read as done; others show the shared risk rating. */
export function stageChip(status: string, risk: { riskRating: string; isOverburn: boolean }): { label: string; tone: RiskTone | 'mute' | 'acc' } {
  if (status === 'Completed') return risk.isOverburn ? { label: 'Done · over', tone: 'warn' } : { label: 'Done', tone: 'ok' };
  if (status === 'Pending' && risk.riskRating === 'Optimal') return { label: 'Not started', tone: 'mute' };
  return riskView(risk.riskRating);
}

export function tradeGroups(plans: TradePlanRow[], siteId: string, blendedWage = computeBlendedWage().blendedWage) {
  const mine = plans.filter((p) => p.site_id === siteId);
  const trades = [...new Set(mine.map((p) => p.trade_category))];
  return trades.map((trade) => {
    const stages = mine.filter((p) => p.trade_category === trade).sort((a, b) => a.stage_order - b.stage_order).map((p) => ({
      plan: p,
      risk: evaluateStageRisk(Number(p.target_shift_ceiling), Number(p.consumed_shifts), Number(p.progress_pct), blendedWage),
    }));
    const totalWeight = stages.reduce((s, x) => s + Number(x.plan.stage_weight_pct || 0), 0);
    const progress = totalWeight > 0
      ? Math.round(stages.reduce((s, x) => s + Number(x.plan.progress_pct || 0) * Number(x.plan.stage_weight_pct || 0), 0) / totalWeight)
      : 0;
    return {
      trade,
      area: Number(stages[0]?.plan.total_area_sqft || 0),
      stages,
      progress,
      ceiling: Math.round(stages.reduce((s, x) => s + Number(x.plan.target_shift_ceiling || 0), 0) * 10) / 10,
      consumed: Math.round(stages.reduce((s, x) => s + Number(x.plan.consumed_shifts || 0), 0) * 10) / 10,
      budget: stages.reduce((s, x) => s + Number(x.plan.allocated_stage_budget || 0), 0),
      wage: stages.reduce((s, x) => s + Number(x.plan.consumed_wage || 0), 0),
      bleed: stages.reduce((s, x) => s + x.risk.profitBleedAmount, 0),
    };
  });
}

/** Moving progress also moves status, as on the web: 0 = not started, 100 = done. */
export function progressChange(pct: number): { progress_pct: number; status: PlanStatus } {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return { progress_pct: p, status: p >= 100 ? 'Completed' : p > 0 ? 'In_Progress' : 'Pending' };
}
