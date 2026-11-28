import { ContractType, MultiTierCrewComposition } from '../../types';

export interface SiteBudgetCalculationParams {
  totalBudget: number;
  contractType: ContractType;
  estimatedMaterialBudget?: number;
  targetMarginPct?: number;
  contingencyPct?: number;
  blendedWage?: number;
  materialExpensesIncurred?: number;
  actualLabourDisbursed?: number;
  categoryEstimates?: Array<{
    id: string;
    name: string;
    estimatedBudget?: number;
    areaSqft?: number;
  }>;
}

export interface CategoryLaborAllocation {
  categoryId: string;
  categoryName: string;
  proportionalWeight: number; // 0.0 - 1.0
  allocatedLaborBudget: number; // Category Labor Budget (INR)
  allowableCategoryShifts: number; // S_cat = Category Labor Budget / W_blended
  areaSqft?: number;
}

export interface SiteBudgetCalculationResult {
  contractType: ContractType;
  totalBudget: number; // B_total
  materialBudget: number; // C_material (0 for LABOUR_ONLY)
  effectiveMaterialCost: number; // C_material used in deductions
  targetMarginPct: number; // M_target %
  targetMarginAmount: number; // M_target in INR
  contingencyPct: number; // C_contingency %
  contingencyAmount: number; // C_contingency in INR
  derivedLaborPool: number; // B_labor
  blendedWage: number; // W_blended
  allowableShiftCeiling: number; // S_ceiling = B_labor / W_blended
  materialExpensesIncurred: number;
  actualLabourDisbursed: number;
  totalExpensesIncurred: number;
  projectedNetProfit: number; // Pi_projected
  projectedNetProfitPct: number;
  isLabourOnly: boolean;
  isMaterialAndLabour: boolean;
  formulaExplanation: {
    contractBadge: string;
    laborPoolEquation: string;
    netProfitEquation: string;
    shiftCeilingEquation: string;
    description: string;
    breakdownRows: Array<{
      label: string;
      amount: number;
      pct?: number;
      type: 'positive' | 'negative' | 'neutral' | 'highlight';
    }>;
  };
  categoryAllocations: CategoryLaborAllocation[];
}

/**
 * Standard default values for site budget calculations
 */
export const BUDGET_DEFAULTS = {
  TARGET_MARGIN_PCT: 35.0,
  CONTINGENCY_PCT: 5.0,
  DEFAULT_MATERIAL_RATIO: 0.30, // 30% default when switching to material+labour
  DEFAULT_BLENDED_WAGE: 850,
};

/**
 * Formats a numeric value into standard Indian Currency string (e.g., ₹1,05,987.00)
 */
export function formatINR(val: number, showDecimals: boolean = false): string {
  const num = Math.round(val * 100) / 100;
  if (isNaN(num)) return '₹0';
  const parts = num.toFixed(showDecimals ? 2 : 0).split('.');
  const integerPart = parts[0];
  const decimalPart = parts.length > 1 && showDecimals ? `.${parts[1]}` : '';

  // Indian number formatting: last 3 digits, then groups of 2
  const isNegative = integerPart.startsWith('-');
  const absInt = isNegative ? integerPart.slice(1) : integerPart;
  
  if (absInt.length <= 3) {
    return `${isNegative ? '-' : ''}₹${absInt}${decimalPart}`;
  }

  const lastThree = absInt.substring(absInt.length - 3);
  const otherNumbers = absInt.substring(0, absInt.length - 3);
  const formattedOther = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',');

  return `${isNegative ? '-' : ''}₹${formattedOther},${lastThree}${decimalPart}`;
}

/**
 * Pure calculation utility executing budget decomposition, allowable shift pools,
 * and margin equations for both Labour-Only and Material + Labour contracts.
 */
export function computeSiteBudgetDecomposition(
  params: SiteBudgetCalculationParams
): SiteBudgetCalculationResult {
  const B_total = Math.max(0, Number(params.totalBudget) || 0);
  const contractType: ContractType =
    params.contractType === 'MATERIAL_AND_LABOUR' ? 'MATERIAL_AND_LABOUR' : 'LABOUR_ONLY';
  const isLabourOnly = contractType === 'LABOUR_ONLY';
  const isMaterialAndLabour = contractType === 'MATERIAL_AND_LABOUR';

  const targetMarginPct = Math.max(0, Math.min(100, Number(params.targetMarginPct ?? BUDGET_DEFAULTS.TARGET_MARGIN_PCT)));
  const contingencyPct = Math.max(0, Math.min(50, Number(params.contingencyPct ?? BUDGET_DEFAULTS.CONTINGENCY_PCT)));
  const W_blended = Math.max(1, Number(params.blendedWage ?? BUDGET_DEFAULTS.DEFAULT_BLENDED_WAGE));

  // Case A: Material + Labour Contract
  // Case B: Labour-Only Contract (Material is ₹0 supplied by Client)
  let C_material = 0;
  if (isMaterialAndLabour) {
    if (params.estimatedMaterialBudget !== undefined && params.estimatedMaterialBudget !== null) {
      C_material = Math.max(0, Number(params.estimatedMaterialBudget));
    } else {
      C_material = Math.round(B_total * BUDGET_DEFAULTS.DEFAULT_MATERIAL_RATIO);
    }
  }

  // Margin and contingency amounts calculated on Gross Contract Budget
  const M_target = Math.round((B_total * (targetMarginPct / 100)) * 100) / 100;
  const C_contingency = Math.round((B_total * (contingencyPct / 100)) * 100) / 100;

  // Derived Labor Pool (B_labor):
  // Case A: B_labor = B_total - (C_material + M_target + C_contingency)
  // Case B: B_labor = B_total - (M_target + C_contingency)
  const nonLaborDeductions = isMaterialAndLabour
    ? C_material + M_target + C_contingency
    : M_target + C_contingency;

  const B_labor = Math.round((B_total - nonLaborDeductions) * 100) / 100;

  // Allowable Shift Ceiling (S_ceiling = B_labor / W_blended)
  const S_ceiling = W_blended > 0
    ? Math.max(0, Math.round((B_labor / W_blended) * 10) / 10)
    : 0;

  // Incurred expenses and actual profit projections
  const matExp = Math.max(0, Number(params.materialExpensesIncurred ?? 0));
  const labExp = Math.max(0, Number(params.actualLabourDisbursed ?? 0));
  const totalExpenses = isMaterialAndLabour ? matExp + labExp : labExp;

  // Real-time projected net profit:
  // Case A: Pi_projected = B_total - (Material Expenses Incurred + Actual Labour Disbursed)
  // Case B: Pi_projected = B_total - Actual Labour Disbursed
  const projectedNetProfit = Math.round((B_total - totalExpenses) * 100) / 100;
  const projectedNetProfitPct = B_total > 0
    ? Math.round(((projectedNetProfit / B_total) * 100) * 10) / 10
    : targetMarginPct;

  // Build formula explanations and equations
  const laborPoolEquation = isMaterialAndLabour
    ? 'B_labor = B_total - (C_material + M_target + C_contingency)'
    : 'B_labor = B_total - (M_target + C_contingency)';

  const netProfitEquation = isMaterialAndLabour
    ? 'Net Profit = Total Amount - Material Cost - Labour Cost'
    : 'Net Profit = Total Amount - Labour Cost';

  const shiftCeilingEquation = `S_ceiling = B_labor (${formatINR(B_labor)}) ÷ W_blended (${formatINR(W_blended)}) = ${S_ceiling.toFixed(1)} shifts`;

  const breakdownRows: Array<{
    label: string;
    amount: number;
    pct?: number;
    type: 'positive' | 'negative' | 'neutral' | 'highlight';
  }> = [
    { label: 'Contract Site Budget (B_total)', amount: B_total, type: 'positive' },
  ];

  if (isMaterialAndLabour) {
    breakdownRows.push({
      label: 'Estimated Paint & Material Cost',
      amount: -C_material,
      pct: B_total > 0 ? Math.round((C_material / B_total) * 100) : 0,
      type: 'negative',
    });
  } else {
    breakdownRows.push({
      label: 'Material Supply (Client Scope)',
      amount: 0,
      pct: 0,
      type: 'neutral',
    });
  }

  breakdownRows.push(
    {
      label: `Target Contractor Profit (${targetMarginPct}%)`,
      amount: -M_target,
      pct: targetMarginPct,
      type: 'negative',
    },
    {
      label: `Contingency Buffer (${contingencyPct}%)`,
      amount: -C_contingency,
      pct: contingencyPct,
      type: 'negative',
    },
    {
      label: 'Allowable Labor Pool (B_labor)',
      amount: B_labor,
      pct: B_total > 0 ? Math.round((B_labor / B_total) * 100) : 0,
      type: 'highlight',
    }
  );

  // Category-wise proportional allocation
  const categoryAllocations = computeCategoryShiftAllocations(
    B_labor,
    W_blended,
    params.categoryEstimates || []
  );

  return {
    contractType,
    totalBudget: B_total,
    materialBudget: C_material,
    effectiveMaterialCost: isMaterialAndLabour ? C_material : 0,
    targetMarginPct,
    targetMarginAmount: M_target,
    contingencyPct,
    contingencyAmount: C_contingency,
    derivedLaborPool: B_labor,
    blendedWage: W_blended,
    allowableShiftCeiling: S_ceiling,
    materialExpensesIncurred: matExp,
    actualLabourDisbursed: labExp,
    totalExpensesIncurred: totalExpenses,
    projectedNetProfit,
    projectedNetProfitPct,
    isLabourOnly,
    isMaterialAndLabour,
    formulaExplanation: {
      contractBadge: isMaterialAndLabour ? 'Turnkey Material + Labour' : 'Labour-Only Service',
      laborPoolEquation,
      netProfitEquation,
      shiftCeilingEquation,
      description: isMaterialAndLabour
        ? 'Contractor procures all paint cans, primer, putty, and sundries. Net margin depends on keeping both paint consumption and shift burn within budget.'
        : 'Client or builder supplies all paint materials. 100% of site budget is dedicated to trade labor, tools, and contractor net margin.',
      breakdownRows,
    },
    categoryAllocations,
  };
}

/**
 * Calculates category-wise labor budget and allowable shift pools:
 * S_cat = Category Labor Budget / W_blended
 */
export function computeCategoryShiftAllocations(
  totalLaborPool: number,
  blendedWage: number,
  categories: Array<{ id: string; name: string; estimatedBudget?: number; areaSqft?: number }>
): CategoryLaborAllocation[] {
  if (!categories || categories.length === 0) {
    return [];
  }

  const validLaborPool = Math.max(0, totalLaborPool);
  const wage = Math.max(1, blendedWage || BUDGET_DEFAULTS.DEFAULT_BLENDED_WAGE);

  // Calculate sum of category estimates or use equal weights
  const totalEstimated = categories.reduce((sum, c) => sum + Math.max(0, Number(c.estimatedBudget || 0)), 0);

  return categories.map((cat, index) => {
    let weight = 0;
    if (totalEstimated > 0) {
      weight = Math.max(0, Number(cat.estimatedBudget || 0)) / totalEstimated;
    } else {
      weight = 1.0 / categories.length;
    }

    const allocatedLaborBudget = Math.round(validLaborPool * weight);
    const allowableCategoryShifts = wage > 0
      ? Math.max(0.5, Math.round((allocatedLaborBudget / wage) * 10) / 10)
      : 0;

    return {
      categoryId: cat.id,
      categoryName: cat.name,
      proportionalWeight: Math.round(weight * 1000) / 1000,
      allocatedLaborBudget,
      allowableCategoryShifts,
      areaSqft: cat.areaSqft,
    };
  });
}
