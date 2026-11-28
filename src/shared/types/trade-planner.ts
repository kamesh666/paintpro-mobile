import { MultiTierCrewComposition } from './index';

export type TradeCategoryType =
  | 'Interior'
  | 'Exterior'
  | 'Grill_Metal'
  | 'Wood_Polish'
  | 'Wood_Enamel'
  | 'Texture'
  | 'Waterproofing'
  | 'Compound_Wall'
  | 'Ceiling'
  | 'General';

export interface CategoryWiseTradePlanSummary {
  categoryId: string;
  categoryName: string;
  specification: string;
  tradeType: TradeCategoryType | string;
  measuredSqft: number;
  ratePerSqft: number;
  subtotalAmount: number;
  allocatedLaborBudget: number;
  allowableShifts: number;
  consumedShifts: number;
  consumedWage: number;
  progressPct: number;
  stageCount: number;
  hasProfitBleed: boolean;
  profitBleedAmount: number;
  riskRating: 'Optimal' | 'Tight' | 'Profit Bleed Alert';
  stages: SiteTradeStagePlan[];
}

export type TradeSiteCondition =
  | 'New_Site'
  | 'Repaint_Rework'
  | 'Deep_Damage_Seepage';

export type TradeStageStatus = 'Pending' | 'In_Progress' | 'Completed';

export interface SiteTradeStagePlan {
  id: string; // TEXT primary key
  org_id: string;
  site_id: string;
  estimation_section_id?: string | null;
  trade_category: TradeCategoryType | string;
  site_condition: TradeSiteCondition | string;
  stage_name: string;
  stage_order: number;
  total_area_sqft: number;
  stage_weight_pct: number;
  planned_sqft_per_shift: number;
  allocated_stage_budget: number;
  target_shift_ceiling: number;
  consumed_shifts: number;
  consumed_wage: number;
  progress_pct: number;
  status: TradeStageStatus | string;
  created_at?: string;
  updated_at?: string;
}

export interface TradeStageRiskEvaluation {
  stageId: string;
  stageName: string;
  targetShifts: number;
  consumedShifts: number;
  progressPct: number;
  varianceShifts: number; // targetShifts - consumedShifts
  isOverburn: boolean;
  overburnShifts: number;
  isProfitBleed: boolean;
  profitBleedAmount: number; // (consumedShifts - targetShifts) * blendedWage
  riskRating: 'Optimal' | 'Tight' | 'Profit Bleed Alert';
  statusMessage: string;
}

export interface TradeStagePresetDefinition {
  name: string;
  description: string;
  baseWeightPct: number;
  plannedSqftPerShift: number;
  repaintingMultiplier: number;
  deepDamageMultiplier: number;
}

export interface TradeShiftPlannerSummary {
  siteId: string;
  tradeCategory: string;
  siteCondition: string;
  siteBudget: number;
  targetProfitPct: number;
  targetProfitAmount: number;
  materialBudget: number;
  contingencyPct: number;
  contingencyAmount: number;
  maxAllowableLabourPool: number;
  blendedDailyWage: number;
  totalAllowableShifts: number;
  tradeBudget: number;
  tradeAllowableShifts: number;
  totalAreaSqft: number;
  stages: SiteTradeStagePlan[];
  totalConsumedShifts: number;
  totalConsumedWage: number;
  overallProgressPct: number;
  totalProfitBleedAmount: number;
  hasProfitBleed: boolean;
  evaluations: TradeStageRiskEvaluation[];
}

export interface TradeLaborPoolParams {
  siteBudget: number;
  targetProfitPct?: number;
  materialBudget?: number;
  contingencyPct?: number;
}

export interface TradeBlendedWageParams {
  crew?: MultiTierCrewComposition;
}
