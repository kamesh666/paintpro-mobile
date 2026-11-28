import {
  SiteConditionType,
  StageStatus,
  SiteStage,
  StageBurnDownMetric,
  StageAllocationSummary,
  CompositeWorkPreset,
  Attendance,
} from '../../types';
import { DEFAULT_LABOUR_CONSTANTS } from './trade-shift-planner';

/**
 * Standard Composite Work Presets for Indian Painting Contracting
 */
export const COMPOSITE_WORK_PRESETS: CompositeWorkPreset[] = [
  {
    id: 'preset-interior-composite-80k',
    name: 'Interior: White Cement + 2 Putty + Scrapping + Primer',
    category: 'Interior',
    specification: 'Interior: 1 coat White Cement + 2 coats Putty + Scrapping + 1 coat Primer',
    defaultCondition: 'New Construction',
    suggestedRatePerSqft: 10,
    suggestedStages: [
      { name: 'Cleaning & Surface Washing', description: 'De-dusting, masonry washing and surface leveling', baseWeightPct: 10 },
      { name: 'Scrapping & Sanding', description: 'Scrapping mortar burrs, rough plaster descaling', baseWeightPct: 10 },
      { name: 'White Cement Application (1 Coat)', description: 'Application of base coat white cement for plaster grip', baseWeightPct: 15 },
      { name: '1st Coat Putty Application', description: 'Coarse filling, undulation leveling across walls & ceiling', baseWeightPct: 25 },
      { name: '2nd Coat Putty Application', description: 'Fine finishing coat of acrylic/polymer putty', baseWeightPct: 20 },
      { name: 'Primer Application (1 Coat)', description: 'Water-based interior primer coat application', baseWeightPct: 20 },
    ],
  },
  {
    id: 'preset-old-repaint-package',
    name: 'Old Repaint: Intensive Scrapping + Putty Touchup + Primer + 2 Coats',
    category: 'Repaint',
    specification: 'Old Repaint: Deep Scrapping + Washing + Putty Touchup + 1 coat Primer + 2 coats Premium Emulsion',
    defaultCondition: 'Old Repaint',
    suggestedRatePerSqft: 18,
    suggestedStages: [
      { name: 'Intensive Scrapping & Flaking Removal', description: 'Removing peeling old paint, loose lime coat', baseWeightPct: 22 },
      { name: 'Surface Cleaning & Jet Wash', description: 'Washing algae, dust and surface grease with water', baseWeightPct: 14 },
      { name: 'Putty Touchup & Leveling', description: 'Spot putty filling on gouges and nail holes', baseWeightPct: 18 },
      { name: 'Sanding & Surface Prep', description: '180-grit water paper sanding for mechanical tooth', baseWeightPct: 12 },
      { name: '1st Coat Primer', description: 'Penetrating primer to seal old chalky layers', baseWeightPct: 14 },
      { name: '2 Coats Emulsion Topcoat', description: 'Two finish coats with roller application', baseWeightPct: 20 },
    ],
  },
  {
    id: 'preset-damage-crack-rework',
    name: 'Damage / Crack Rework: Crack Filling + Plaster Rework + 2 Putty + Primer',
    category: 'Waterproofing',
    specification: 'Damage / Crack Rework: V-Groove Crack Opening + Polymer Crack Filler + Plaster Repair + 2 coats Putty + 1 coat Primer',
    defaultCondition: 'Damage / Crack Rework',
    suggestedRatePerSqft: 24,
    suggestedStages: [
      { name: 'Cleaning & Paint Removal', description: 'Clearing damaged zone and loose plaster', baseWeightPct: 10 },
      { name: 'Surface Crack & Plaster Repair', description: 'V-groove chase cutting, elastomeric crack paste filling and mesh embedding', baseWeightPct: 24 },
      { name: 'Scrapping & Sanding', description: 'Feathering patch boundaries to flush plaster', baseWeightPct: 12 },
      { name: '1st Coat Putty Application', description: 'Full surface skim coat to unify texture', baseWeightPct: 20 },
      { name: '2nd Coat Putty Application', description: 'Superfine putty layer for glass-smooth sheen', baseWeightPct: 18 },
      { name: 'Primer Application (1 Coat)', description: 'Alkali-resistant sealer primer application', baseWeightPct: 16 },
    ],
  },
  {
    id: 'preset-exterior-weatherproof',
    name: 'Exterior: Pressure Wash + Primer + 2 Coats Apex',
    category: 'Exterior',
    specification: 'Exterior: Pressure Wash + Crack Filling + 1 coat Exterior Primer + 2 coats Apex Weatherproof Emulsion',
    defaultCondition: 'New Construction',
    suggestedRatePerSqft: 22,
    suggestedStages: [
      { name: 'High-Pressure Water Wash', description: 'Pressure washing fungal growth and efflorescence', baseWeightPct: 15 },
      { name: 'Exterior Crack Repair', description: 'Filling structural shrinkage cracks with exterior sealants', baseWeightPct: 15 },
      { name: 'Exterior Primer (1 Coat)', description: 'Deep penetrating exterior acrylic primer', baseWeightPct: 25 },
      { name: '1st Coat Apex Weatherproof', description: 'First coat with anti-algal protection', baseWeightPct: 23 },
      { name: '2nd Coat Apex Finish', description: 'Uniform weather-shield topcoat with brush trimming', baseWeightPct: 22 },
    ],
  },
];

/**
 * Normalizes weight percentages so they strictly sum to 100%
 */
export function normalizeWeights(weights: number[]): number[] {
  const sum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (sum <= 0) {
    const equal = Math.round((100 / (weights.length || 1)) * 10) / 10;
    return weights.map(() => equal);
  }
  let currentSum = 0;
  const normalized = weights.map((w, i) => {
    if (i === weights.length - 1) {
      return Math.max(1, Math.round((100 - currentSum) * 10) / 10);
    }
    const val = Math.round(((w / sum) * 100) * 10) / 10;
    currentSum += val;
    return val;
  });
  return normalized;
}

/**
 * Condition-Aware Weight Adjustment:
 * - New Construction: Standard weight distribution
 * - Old Repaint: Elevates Cleaning & Scrapping labor weight by 50%
 * - Damage / Crack Rework: Injects/elevates surface repair milestone by 20-25%
 */
export function adjustWeightsForCondition(
  stages: Array<{ name: string; baseWeight: number }>,
  condition: SiteConditionType
): number[] {
  const isOldRepaint = condition === 'Old Repaint';
  const isCrackRework = condition === 'Damage / Crack Rework';

  const adjustedRaw = stages.map(st => {
    const lower = (st.name || '').toLowerCase();
    let w = st.baseWeight;

    // Condition 1: Old Repaint elevates Cleaning & Scrapping by +50%
    if (isOldRepaint) {
      if (lower.includes('cleaning') || lower.includes('washing') || lower.includes('wash')) {
        w = w * 1.5;
      }
      if (lower.includes('scrap') || lower.includes('scrapping') || lower.includes('sand')) {
        w = w * 1.5;
      }
    }

    // Condition 2: Damage / Crack Rework elevates crack & plaster repair
    if (isCrackRework) {
      if (lower.includes('crack') || lower.includes('repair') || lower.includes('rework') || lower.includes('patch')) {
        w = Math.max(w * 1.6, 22);
      }
      if (lower.includes('cleaning') || lower.includes('scrap')) {
        w = w * 1.2;
      }
    }

    return w;
  });

  return normalizeWeights(adjustedRaw);
}

/**
 * Specification Decomposer:
 * Decomposes composite work specifications into ordered sequential milestones.
 */
export function decomposeWorkSpecification(
  specText: string,
  condition: SiteConditionType = 'New Construction'
): Array<{
  name: string;
  description: string;
  baseWeightPct: number;
  adjustedWeightPct: number;
}> {
  const text = (specText || '').trim().toLowerCase();

  // Check if it directly matches a predefined preset
  const matchedPreset = COMPOSITE_WORK_PRESETS.find(
    p => (p.specification || '').toLowerCase() === text || (p.name || '').toLowerCase() === text
  );

  let rawStages: Array<{ name: string; description: string; baseWeight: number }> = [];

  if (matchedPreset) {
    rawStages = matchedPreset.suggestedStages.map(s => ({
      name: s.name,
      description: s.description,
      baseWeight: s.baseWeightPct,
    }));
  } else {
    // Dynamic sequential parser
    // Sequence order:
    // 1. Cleaning / Prep
    // 2. Crack / Damage Repair (if rework condition or mentioned)
    // 3. Scrapping / Sanding
    // 4. White Cement Basecoat
    // 5. Putty 1
    // 6. Putty 2
    // 7. Putty Sanding & Smoothing
    // 8. Primer
    // 9. Emulsion / Paint Coat 1
    // 10. Emulsion / Paint Coat 2 / Finish

    // 1. Cleaning
    rawStages.push({
      name: 'Cleaning & Surface Washing',
      description: 'De-dusting, masonry clearing, water wash and masking',
      baseWeight: 10,
    });

    // 2. Crack / Damage Repair
    const hasCrackKeyword = text.includes('crack') || text.includes('damage') || text.includes('rework') || text.includes('patch') || text.includes('repair');
    if (hasCrackKeyword || condition === 'Damage / Crack Rework') {
      rawStages.push({
        name: 'Surface Repair & Crack Filling',
        description: 'V-groove chasing, elastomeric paste filling and plaster repair',
        baseWeight: condition === 'Damage / Crack Rework' ? 22 : 15,
      });
    }

    // 3. Scrapping
    const hasScrapping = text.includes('scrap') || text.includes('scrapping') || text.includes('sand') || condition === 'Old Repaint';
    if (hasScrapping || text.includes('putty') || text.includes('cement')) {
      rawStages.push({
        name: 'Scrapping & Sanding',
        description: 'Removing plaster burrs, loose flakes and creating mechanical profile',
        baseWeight: condition === 'Old Repaint' ? 18 : 12,
      });
    }

    // 4. White Cement
    if (text.includes('white cement') || text.includes('cement coat') || text.includes('base coat')) {
      rawStages.push({
        name: 'White Cement Basecoat',
        description: 'Uniform application of white cement slurry/coat for pore blocking',
        baseWeight: 15,
      });
    }

    // 5. Putty Coated Milestones
    if (text.includes('putty')) {
      if (text.includes('2 coat') || text.includes('2 coats') || text.includes('two coat') || !text.includes('1 coat')) {
        rawStages.push({
          name: '1st Coat Putty Application',
          description: 'Base leveling coat across walls and undulated plaster',
          baseWeight: 22,
        });
        rawStages.push({
          name: '2nd Coat Putty Application',
          description: 'Fine skim coat for pinhole-free finish',
          baseWeight: 20,
        });
      } else {
        rawStages.push({
          name: 'Putty Application (1 Coat)',
          description: 'Single smooth coat for wall leveling',
          baseWeight: 22,
        });
      }

      // Sanding milestone after putty
      rawStages.push({
        name: 'Putty Sanding & Leveling',
        description: '180/220 grit paper sanding with halogen lamp inspection',
        baseWeight: 10,
      });
    }

    // 6. Primer Application
    if (text.includes('primer') || text.includes('sealer') || rawStages.length > 0) {
      rawStages.push({
        name: 'Primer Application (1 Coat)',
        description: 'Acrylic penetrating primer coat to seal porosity',
        baseWeight: 16,
      });
    }

    // 7. Paint / Emulsion
    if (text.includes('paint') || text.includes('emulsion') || text.includes('apex') || text.includes('tractor') || text.includes('royal')) {
      rawStages.push({
        name: '1st Coat Emulsion Paint',
        description: 'First intermediate topcoat application with roller',
        baseWeight: 18,
      });
      rawStages.push({
        name: '2nd Coat Finish Paint',
        description: 'Final protective finish coat with edge cutting',
        baseWeight: 18,
      });
    }
  }

  // Ensure there are at least 3 stages
  if (rawStages.length < 3) {
    rawStages = [
      { name: 'Cleaning & Surface Prep', description: 'Washing, scrapping and masking', baseWeight: 20 },
      { name: 'Primer & Base Application', description: 'Basecoat / primer application', baseWeight: 35 },
      { name: 'Topcoat Paint Application', description: 'Finish coat application', baseWeight: 45 },
    ];
  }

  // Calculate base normalized weights
  const baseWeights = normalizeWeights(rawStages.map(s => s.baseWeight));

  // Calculate condition adjusted weights
  const adjustedWeights = adjustWeightsForCondition(
    rawStages.map(s => ({ name: s.name, baseWeight: s.baseWeight })),
    condition
  );

  return rawStages.map((stage, idx) => ({
    name: stage.name,
    description: stage.description,
    baseWeightPct: baseWeights[idx],
    adjustedWeightPct: adjustedWeights[idx],
  }));
}

/**
 * Computes allowable shifts and target labor budget per stage
 */
export function generateAllocatedStages(params: {
  siteId: string;
  userId?: string;
  orgId?: string;
  specificationText: string;
  condition: SiteConditionType;
  totalBudget: number;
  targetProfitPct?: number;
  materialBudget?: number;
  contingencyPct?: number;
  blendedDailyWage?: number;
}): SiteStage[] {
  const {
    siteId,
    userId = 'usr-contractor-01',
    orgId = 'org-contractor-01',
    specificationText,
    condition,
    totalBudget,
    targetProfitPct = DEFAULT_LABOUR_CONSTANTS.DEFAULT_TARGET_PROFIT_PCT,
    contingencyPct = DEFAULT_LABOUR_CONSTANTS.DEFAULT_CONTINGENCY_PCT,
    blendedDailyWage = DEFAULT_LABOUR_CONSTANTS.PAINTER_WAGE,
  } = params;

  // Decompose specification
  const decomposed = decomposeWorkSpecification(specificationText, condition);

  // Financial pool calculation
  const targetProfit = Math.round(totalBudget * (targetProfitPct / 100));
  const contingency = Math.round(totalBudget * (contingencyPct / 100));
  const material = params.materialBudget ?? Math.round(totalBudget * 0.3); // default 30% material if not specified

  const maxLabourSpend = Math.max(0, totalBudget - (targetProfit + material + contingency));
  const totalAllowableShifts = blendedDailyWage > 0
    ? Math.round((maxLabourSpend / blendedDailyWage) * 10) / 10
    : 0;

  const now = new Date().toISOString();

  return decomposed.map((item, index) => {
    const stageBudget = Math.round(maxLabourSpend * (item.adjustedWeightPct / 100));
    const stageShifts = blendedDailyWage > 0
      ? Math.round((stageBudget / blendedDailyWage) * 10) / 10
      : Math.round((totalAllowableShifts * (item.adjustedWeightPct / 100)) * 10) / 10;

    return {
      id: `stage-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`,
      site_id: siteId,
      org_id: orgId,
      user_id: userId,
      order_index: index + 1,
      name: item.name,
      description: item.description,
      site_condition: condition,
      standard_weight_pct: item.baseWeightPct,
      adjusted_weight_pct: item.adjustedWeightPct,
      target_shifts: stageShifts,
      target_labor_budget: stageBudget,
      status: index === 0 ? ('In Progress' as StageStatus) : ('Pending' as StageStatus),
      completion_date: null,
      notes: `Allocated via Process-Stage Engine (${condition})`,
      created_at: now,
      updated_at: now,
    };
  });
}

/**
 * Real-time Active Stage Burn-Down Tracker
 * Compares allocated shifts vs consumed shifts from attendance logs
 */
export function calculateStageBurnDownMetrics(
  stages: SiteStage[],
  attendance: Attendance[]
): StageAllocationSummary {
  // Filter attendance to this site only
  const sortedStages = [...stages].sort((a, b) => a.order_index - b.order_index);

  let totalAllocatedShifts = 0;
  let totalConsumedShifts = 0;
  let totalTargetLaborBudget = 0;
  let totalActualLaborSpent = 0;
  let completedStages = 0;
  let inProgressStages = 0;
  let pendingStages = 0;
  let overburnStagesCount = 0;

  const siteId = sortedStages[0]?.site_id || '';
  const siteCondition = sortedStages[0]?.site_condition || 'New Construction';

  const stageMetrics: StageBurnDownMetric[] = sortedStages.map(stage => {
    // Linked shifts to this stage
    const stageAttendance = attendance.filter(a => a.stage_id === stage.id);

    const shiftsConsumed = Math.round(
      stageAttendance.reduce((sum, a) => sum + Number(a.shift_count || 0), 0) * 10
    ) / 10;

    const laborSpent = Math.round(
      stageAttendance.reduce((sum, a) => sum + Number(a.wage_for_day || 0), 0) * 100
    ) / 100;

    const varianceShifts = Math.round((stage.target_shifts - shiftsConsumed) * 10) / 10;
    const varianceAmount = Math.round((stage.target_labor_budget - laborSpent) * 100) / 100;

    const burnRatePct = stage.target_shifts > 0
      ? Math.round((shiftsConsumed / stage.target_shifts) * 1000) / 10
      : 0;

    const isOverburn = shiftsConsumed > stage.target_shifts || (stage.target_labor_budget > 0 && laborSpent > stage.target_labor_budget);
    const overburnShifts = Math.max(0, Math.round((shiftsConsumed - stage.target_shifts) * 10) / 10);

    const distinctWorkers = new Set(stageAttendance.map(a => a.labour_id));

    // Determine latest date
    const sortedDates = stageAttendance.map(a => a.date).sort().reverse();
    const lastWorkedDate = sortedDates[0] || null;

    if (stage.status === 'Completed') completedStages++;
    else if (stage.status === 'In Progress') inProgressStages++;
    else pendingStages++;

    if (isOverburn) overburnStagesCount++;

    totalAllocatedShifts += stage.target_shifts;
    totalConsumedShifts += shiftsConsumed;
    totalTargetLaborBudget += stage.target_labor_budget;
    totalActualLaborSpent += laborSpent;

    return {
      stage,
      shifts_consumed: shiftsConsumed,
      labor_spent: laborSpent,
      variance_shifts: varianceShifts,
      variance_amount: varianceAmount,
      burn_rate_pct: burnRatePct,
      is_overburn: isOverburn,
      overburn_shifts: overburnShifts,
      assigned_workers_count: distinctWorkers.size,
      last_worked_date: lastWorkedDate,
    };
  });

  const totalStages = sortedStages.length;
  const overallProgressPct = totalStages > 0
    ? Math.round((completedStages / totalStages) * 100)
    : 0;

  const currentActiveStage = sortedStages.find(s => s.status === 'In Progress')
    || sortedStages.find(s => s.status === 'Pending')
    || sortedStages[sortedStages.length - 1]
    || null;

  return {
    siteId,
    siteCondition,
    totalStages,
    completedStages,
    inProgressStages,
    pendingStages,
    totalAllocatedShifts: Math.round(totalAllocatedShifts * 10) / 10,
    totalConsumedShifts: Math.round(totalConsumedShifts * 10) / 10,
    totalTargetLaborBudget: Math.round(totalTargetLaborBudget),
    totalActualLaborSpent: Math.round(totalActualLaborSpent),
    overallProgressPct,
    hasOverburn: overburnStagesCount > 0,
    overburnStagesCount,
    currentActiveStage,
    stageMetrics,
  };
}
