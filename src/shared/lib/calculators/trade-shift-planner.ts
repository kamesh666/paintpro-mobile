import {
  TradeCategoryType,
  TradeSiteCondition,
  SiteTradeStagePlan,
  TradeStageRiskEvaluation,
  TradeStagePresetDefinition,
  MultiTierCrewComposition,
  ContractType,
} from '../../types';
import {
  computeSiteBudgetDecomposition,
  computeCategoryShiftAllocations,
  formatINR,
} from '../algorithms/site-budget-calculator';

export {
  computeSiteBudgetDecomposition,
  computeCategoryShiftAllocations,
  formatINR,
};

export const DEFAULT_LABOUR_CONSTANTS = {
  MASTER_PAINTER_WAGE: 900,
  PAINTER_WAGE: 700,
  HELPER_WAGE: 500,
  DEFAULT_MASTER_COUNT: 1,
  DEFAULT_PAINTER_COUNT: 2,
  DEFAULT_HELPER_COUNT: 2,
  DEFAULT_PRODUCTIVITY_SQFT_PER_SHIFT: 300, // sqft per man-shift (prep + 2 coats)
  DEFAULT_TARGET_PROFIT_PCT: 25,
  DEFAULT_CONTINGENCY_PCT: 5,
  DEFAULT_TARGET_DAYS: 15,
  DEFAULT_CREW_SIZE: 5,
};

export const DEFAULT_TRADE_CREW_WAGES = {
  MASTER_PAINTER: 900,
  PAINTER: 700,
  HELPER: 500,
  DEFAULT_PROFIT_PCT: 25,
  DEFAULT_CONTINGENCY_PCT: 5,
};

/**
 * Standard Trade Categories supported by PaintPro
 */
export const TRADE_CATEGORIES: Array<{
  id: TradeCategoryType;
  label: string;
  defaultRatePerSqft: number;
  icon: string;
  description: string;
}> = [
  { id: 'Interior', label: 'Interior Painting', defaultRatePerSqft: 18, icon: 'Home', description: 'Walls, Ceilings, Putty & Emulsion' },
  { id: 'Exterior', label: 'Exterior Painting', defaultRatePerSqft: 22, icon: 'Sun', description: 'Weatherproof Emulsion & Apex Ultima' },
  { id: 'Grill_Metal', label: 'Grill & Metal', defaultRatePerSqft: 28, icon: 'Shield', description: 'Anti-Rust Red Oxide & Synthetic Enamel' },
  { id: 'Wood_Polish', label: 'Wood Polish', defaultRatePerSqft: 45, icon: 'Sparkles', description: 'Sealer, Staining, Melamyne & PU Buffing' },
  { id: 'Wood_Enamel', label: 'Wood Enamel', defaultRatePerSqft: 32, icon: 'Layers', description: 'Doors, Windows & Gloss Enamel Finishes' },
  { id: 'Texture', label: 'Texture & Royal', defaultRatePerSqft: 55, icon: 'Palette', description: 'Designer Wall Finishes, Stucco & Glaze' },
  { id: 'Waterproofing', label: 'Waterproofing', defaultRatePerSqft: 40, icon: 'Droplets', description: 'Crack Filling, Mesh & Elastomeric Seal' },
  { id: 'Compound_Wall', label: 'Compound Wall', defaultRatePerSqft: 16, icon: 'Layers', description: 'White Cement, Primer & Apex Finish' },
  { id: 'Ceiling', label: 'Ceiling Distemper', defaultRatePerSqft: 15, icon: 'Home', description: 'Acrylic Distemper & Base White Emulsion' },
];

/**
 * Maps any Category Name or Specification string from Area Estimation to a TradeCategoryType
 */
export function matchCategoryNameToTradeType(name: string = '', spec: string = ''): TradeCategoryType {
  const combined = `${name} ${spec}`.toLowerCase();

  if (combined.includes('waterproof') || combined.includes('dam') || combined.includes('damp') || combined.includes('leak') || combined.includes('dr. fixit')) {
    return 'Waterproofing';
  }
  if (combined.includes('texture') || combined.includes('royal') || combined.includes('designer') || combined.includes('stucco') || combined.includes('metallic') || combined.includes('glaze')) {
    return 'Texture';
  }
  if (combined.includes('wood polish') || combined.includes('melamyne') || combined.includes('pu polish') || combined.includes('touchwood') || combined.includes('sealer') || combined.includes('stain')) {
    return 'Wood_Polish';
  }
  if (combined.includes('door') || combined.includes('window') || combined.includes('wood enamel') || combined.includes('enamel') || combined.includes('gloss')) {
    return 'Wood_Enamel';
  }
  if (combined.includes('grill') || combined.includes('metal') || combined.includes('gate') || combined.includes('iron') || combined.includes('red oxide') || combined.includes('railing')) {
    return 'Grill_Metal';
  }
  if (combined.includes('compound') || combined.includes('boundary') || combined.includes('parapet')) {
    return 'Compound_Wall';
  }
  if (combined.includes('ceiling') || combined.includes('distemper') || combined.includes('false ceiling')) {
    return 'Ceiling';
  }
  if (combined.includes('exterior') || combined.includes('elevation') || combined.includes('apex') || combined.includes('weather') || combined.includes('raincoat')) {
    return 'Exterior';
  }
  return 'Interior';
}

/**
 * Trade Stage Breakdown Presets with Condition Calibration Multipliers
 */
export const TRADE_STAGE_PRESETS: Record<TradeCategoryType, TradeStagePresetDefinition[]> = {
  Interior: [
    {
      name: 'Step 1: Surface Cleaning & Washing',
      description: 'De-dusting, loose plaster washing and masonry cleaning',
      baseWeightPct: 10,
      plannedSqftPerShift: 1000,
      repaintingMultiplier: 1.6,
      deepDamageMultiplier: 1.8,
    },
    {
      name: 'Step 2: Scrapping & Plaster Prep',
      description: 'Mortar descaling, scrapping old lime, hairline sanding',
      baseWeightPct: 12,
      plannedSqftPerShift: 750,
      repaintingMultiplier: 1.8,
      deepDamageMultiplier: 2.2,
    },
    {
      name: 'Step 3: Putty Coat 1 (Base Leveling)',
      description: 'Coarse leveling coat to rectify surface undulations',
      baseWeightPct: 25,
      plannedSqftPerShift: 450,
      repaintingMultiplier: 1.1,
      deepDamageMultiplier: 1.4,
    },
    {
      name: 'Step 4: Putty Coat 2 (Fine Smooth Finish)',
      description: 'Ultra-smooth finishing putty layer',
      baseWeightPct: 20,
      plannedSqftPerShift: 500,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.2,
    },
    {
      name: 'Step 5: Primer Coat Application',
      description: 'Deep penetrating water-based interior acrylic primer',
      baseWeightPct: 15,
      plannedSqftPerShift: 800,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.4,
    },
    {
      name: 'Step 6: Topcoat Emulsion (2 Finishing Coats)',
      description: 'Two uniform roller topcoats with precision edge cutting',
      baseWeightPct: 18,
      plannedSqftPerShift: 600,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Exterior: [
    {
      name: 'Step 1: High-Pressure Jet Washing',
      description: 'Washing fungal spores, dust, moss, and efflorescence',
      baseWeightPct: 15,
      plannedSqftPerShift: 900,
      repaintingMultiplier: 1.7,
      deepDamageMultiplier: 2.0,
    },
    {
      name: 'Step 2: Exterior Crack & Plaster Repair',
      description: 'V-groove chase opening, polymer crack filling & mesh patch',
      baseWeightPct: 18,
      plannedSqftPerShift: 350,
      repaintingMultiplier: 1.6,
      deepDamageMultiplier: 2.5,
    },
    {
      name: 'Step 3: Penetrating Exterior Primer Coat',
      description: 'Alkali-resistant sealer primer for masonry adhesion',
      baseWeightPct: 22,
      plannedSqftPerShift: 650,
      repaintingMultiplier: 1.3,
      deepDamageMultiplier: 1.5,
    },
    {
      name: 'Step 4: 1st Coat Weatherproof Emulsion',
      description: 'First protective coat of anti-algal exterior emulsion',
      baseWeightPct: 23,
      plannedSqftPerShift: 550,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.1,
    },
    {
      name: 'Step 5: 2nd Coat Weather-Shield Topcoat',
      description: 'Final weather-tough finish with trim & parapet detailing',
      baseWeightPct: 22,
      plannedSqftPerShift: 550,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Grill_Metal: [
    {
      name: 'Step 1: Wire Brush Rust & Scale Removal',
      description: 'Heavy mechanical wire brushing & solvent degreasing',
      baseWeightPct: 28,
      plannedSqftPerShift: 250,
      repaintingMultiplier: 1.8,
      deepDamageMultiplier: 2.4,
    },
    {
      name: 'Step 2: Red Oxide / Zinc Chromate Primer',
      description: 'Complete immersion/brush anti-corrosion barrier primer',
      baseWeightPct: 32,
      plannedSqftPerShift: 300,
      repaintingMultiplier: 1.4,
      deepDamageMultiplier: 1.6,
    },
    {
      name: 'Step 3: Synthetic Enamel 1st Coat',
      description: 'First high-solids synthetic enamel barrier coat',
      baseWeightPct: 20,
      plannedSqftPerShift: 350,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
    {
      name: 'Step 4: Synthetic Enamel 2nd Gloss Finish',
      description: 'Final mirror-gloss or satin topcoat with zero runs',
      baseWeightPct: 20,
      plannedSqftPerShift: 350,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Wood_Polish: [
    {
      name: 'Step 1: Deep Wood Sanding & Grain Cleaning',
      description: '80-120-180 grit step-down sanding across wood grain',
      baseWeightPct: 22,
      plannedSqftPerShift: 180,
      repaintingMultiplier: 1.6,
      deepDamageMultiplier: 2.2,
    },
    {
      name: 'Step 2: Staining & Color Uniformity',
      description: 'Applying wood stain tone to match architectural spec',
      baseWeightPct: 18,
      plannedSqftPerShift: 250,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.5,
    },
    {
      name: 'Step 3: Sanding Sealer Base Coats (2 Coats)',
      description: 'Applying high-build sealer with dry-sanding between coats',
      baseWeightPct: 30,
      plannedSqftPerShift: 200,
      repaintingMultiplier: 1.3,
      deepDamageMultiplier: 1.5,
    },
    {
      name: 'Step 4: PU / Melamyne High-Gloss Buffing Topcoat',
      description: 'Spray/pad application of polyurethane or Melamyne gloss',
      baseWeightPct: 30,
      plannedSqftPerShift: 160,
      repaintingMultiplier: 1.1,
      deepDamageMultiplier: 1.2,
    },
  ],
  Wood_Enamel: [
    {
      name: 'Step 1: Heavy Sanding & Old Paint De-Glossing',
      description: 'Scuff sanding old varnish/paint to create mechanical anchor',
      baseWeightPct: 25,
      plannedSqftPerShift: 220,
      repaintingMultiplier: 1.7,
      deepDamageMultiplier: 2.2,
    },
    {
      name: 'Step 2: Wood Primer & Grain Filling Paste',
      description: 'Alkali-resistant wood primer and crack paste filling',
      baseWeightPct: 25,
      plannedSqftPerShift: 280,
      repaintingMultiplier: 1.3,
      deepDamageMultiplier: 1.6,
    },
    {
      name: 'Step 3: Enamel Undercoat & Fine Sanding',
      description: 'High-opacity undercoat with 320-grit wet finishing',
      baseWeightPct: 25,
      plannedSqftPerShift: 320,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.2,
    },
    {
      name: 'Step 4: Premium Gloss / Satin Enamel Finish',
      description: 'Two uniform coats of polyurethane enamel finish',
      baseWeightPct: 25,
      plannedSqftPerShift: 300,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Texture: [
    {
      name: 'Step 1: Substrate True-Leveling & Primer Base',
      description: 'Plaster correction, priming, and masking adjacent frames',
      baseWeightPct: 20,
      plannedSqftPerShift: 500,
      repaintingMultiplier: 1.4,
      deepDamageMultiplier: 1.8,
    },
    {
      name: 'Step 2: Trowel / Spray Base Texture Application',
      description: 'Heavy quartz/acrylic grain aggregate troweling',
      baseWeightPct: 40,
      plannedSqftPerShift: 250,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.5,
    },
    {
      name: 'Step 3: Pattern Roller Tooling & Head Rubbing',
      description: 'Manual designer tooling to create requested pattern/swirl',
      baseWeightPct: 20,
      plannedSqftPerShift: 300,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.2,
    },
    {
      name: 'Step 4: Glaze / Metallic Topcoat Protective Clear',
      description: 'Dual-tone metallic glaze sponge wash and acrylic sealer',
      baseWeightPct: 20,
      plannedSqftPerShift: 450,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Waterproofing: [
    {
      name: 'Step 1: Concrete Chiseling & Joint Grinding',
      description: 'Grinding honeycomb spots, clearing loose mortar and dust',
      baseWeightPct: 25,
      plannedSqftPerShift: 200,
      repaintingMultiplier: 1.5,
      deepDamageMultiplier: 2.2,
    },
    {
      name: 'Step 2: Elastomeric Polymer Crack Paste Injection',
      description: 'Flexible polyurethane/epoxy paste for active leak paths',
      baseWeightPct: 30,
      plannedSqftPerShift: 180,
      repaintingMultiplier: 1.7,
      deepDamageMultiplier: 2.5,
    },
    {
      name: 'Step 3: 1st Coat Fibre-Mesh Membrane Embedding',
      description: 'Non-woven glass fiber mesh embedded in liquid polymer',
      baseWeightPct: 25,
      plannedSqftPerShift: 280,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.4,
    },
    {
      name: 'Step 4: 2nd Coat UV-Resistant Water-Barrier Shield',
      description: 'Heavy barrier coat with cross-hatch application pattern',
      baseWeightPct: 20,
      plannedSqftPerShift: 320,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Compound_Wall: [
    {
      name: 'Step 1: Wire Brush Scrapping & Pressure Wash',
      description: 'Removing external algae, moss, loose cement mortar',
      baseWeightPct: 20,
      plannedSqftPerShift: 800,
      repaintingMultiplier: 1.6,
      deepDamageMultiplier: 2.0,
    },
    {
      name: 'Step 2: White Cement Base Gripping Coat',
      description: 'Hydraulic white cement base for raw brick/plaster bonding',
      baseWeightPct: 30,
      plannedSqftPerShift: 600,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.5,
    },
    {
      name: 'Step 3: Exterior Primer Undercoat',
      description: 'Alkali-resistant exterior masonry primer sealer',
      baseWeightPct: 25,
      plannedSqftPerShift: 700,
      repaintingMultiplier: 1.1,
      deepDamageMultiplier: 1.3,
    },
    {
      name: 'Step 4: Weather-Tough Exterior Finish Coat',
      description: 'Two durable coats of weatherproof exterior emulsion',
      baseWeightPct: 25,
      plannedSqftPerShift: 600,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  Ceiling: [
    {
      name: 'Step 1: Scaffolding, Masking & Plaster Cleaning',
      description: 'Ceiling scaffolding prep, fan/light masking, spider-web removal',
      baseWeightPct: 15,
      plannedSqftPerShift: 700,
      repaintingMultiplier: 1.5,
      deepDamageMultiplier: 1.8,
    },
    {
      name: 'Step 2: 1st Coat Ceiling Putty & Undulation Sanding',
      description: 'Overhead fine leveling putty application',
      baseWeightPct: 35,
      plannedSqftPerShift: 380,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.4,
    },
    {
      name: 'Step 3: Ceiling Primer Coat',
      description: 'Ultra-flat white ceiling primer application',
      baseWeightPct: 20,
      plannedSqftPerShift: 650,
      repaintingMultiplier: 1.1,
      deepDamageMultiplier: 1.2,
    },
    {
      name: 'Step 4: Matte White Emulsion / Distemper (2 Coats)',
      description: 'Non-reflective bright white ceiling topcoats',
      baseWeightPct: 30,
      plannedSqftPerShift: 500,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
  General: [
    {
      name: 'Step 1: Surface Preparation & Masking',
      description: 'Cleaning, sanding, repairing and perimeter masking',
      baseWeightPct: 25,
      plannedSqftPerShift: 600,
      repaintingMultiplier: 1.5,
      deepDamageMultiplier: 2.0,
    },
    {
      name: 'Step 2: Base Coat & Primer Application',
      description: 'Penetrating primer or leveling undercoat',
      baseWeightPct: 35,
      plannedSqftPerShift: 500,
      repaintingMultiplier: 1.2,
      deepDamageMultiplier: 1.4,
    },
    {
      name: 'Step 3: Finish Topcoats (2 Coats)',
      description: 'Two uniform finish topcoats with clean edge cutting',
      baseWeightPct: 40,
      plannedSqftPerShift: 450,
      repaintingMultiplier: 1.0,
      deepDamageMultiplier: 1.0,
    },
  ],
};

/**
 * Step 1: Net Allowable Labour Allocation (From Profit Planner)
 *
 * Given:
 * - Total Site Budget: B = site.total_budget
 * - Target Contractor Profit: P% (e.g. 25%)
 * - Material Budget: M (e.g. 30% of B or from material inventory)
 * - Petty Cash Contingency: C% (default 5%)
 *
 * Target Profit (₹) = B * (P / 100)
 * Contingency Pool (₹) = B * (C / 100)
 * Max Allowable Labour Pool (Lmax) = B - (Target Profit + M + Contingency Pool)
 */
export function computeSiteLaborPool(
  siteBudget: number,
  targetProfitPct: number = DEFAULT_TRADE_CREW_WAGES.DEFAULT_PROFIT_PCT,
  materialBudget: number = 0,
  contingencyPct: number = DEFAULT_TRADE_CREW_WAGES.DEFAULT_CONTINGENCY_PCT,
  contractType: ContractType = 'LABOUR_ONLY'
): {
  siteBudget: number;
  targetProfitPct: number;
  targetProfitAmount: number;
  materialBudget: number;
  contingencyPct: number;
  contingencyAmount: number;
  maxAllowableLabourPool: number;
} {
  const B = Math.max(0, Number(siteBudget) || 0);
  const P = Math.max(0, Math.min(100, Number(targetProfitPct) || 0));
  const isMat = contractType === 'MATERIAL_AND_LABOUR';
  const M = isMat ? Math.max(0, Number(materialBudget) || 0) : 0;
  const C = Math.max(0, Math.min(50, Number(contingencyPct) || 0));

  const targetProfitAmount = Math.round((B * (P / 100)) * 100) / 100;
  const contingencyAmount = Math.round((B * (C / 100)) * 100) / 100;
  const maxAllowableLabourPool = Math.round((B - (targetProfitAmount + M + contingencyAmount)) * 100) / 100;

  return {
    siteBudget: B,
    targetProfitPct: P,
    targetProfitAmount,
    materialBudget: M,
    contingencyPct: C,
    contingencyAmount,
    maxAllowableLabourPool,
  };
}

/**
 * Step 2: Blended Daily Crew Wage (W_blended)
 *
 * Given site workforce tier ratio:
 * W_blended = [(Nm * Wm) + (Np * Wp) + (Nh * Wh)] / (Nm + Np + Nh)
 * Total Project Allowable Man-Shifts (S_total) = Lmax / W_blended
 */
export function computeBlendedWage(crewRatios?: {
  masterPainter?: { count: number; dailyWage: number };
  painter?: { count: number; dailyWage: number };
  helper?: { count: number; dailyWage: number };
} | MultiTierCrewComposition): {
  blendedWage: number;
  totalHeadcount: number;
  masterCount: number;
  painterCount: number;
  helperCount: number;
  dailyCrewCost: number;
} {
  const masterCount = Math.max(0, Number(crewRatios?.masterPainter?.count ?? 1));
  const masterWage = Math.max(0, Number(crewRatios?.masterPainter?.dailyWage ?? DEFAULT_TRADE_CREW_WAGES.MASTER_PAINTER));

  const painterCount = Math.max(0, Number(crewRatios?.painter?.count ?? 2));
  const painterWage = Math.max(0, Number(crewRatios?.painter?.dailyWage ?? DEFAULT_TRADE_CREW_WAGES.PAINTER));

  const helperCount = Math.max(0, Number(crewRatios?.helper?.count ?? 2));
  const helperWage = Math.max(0, Number(crewRatios?.helper?.dailyWage ?? DEFAULT_TRADE_CREW_WAGES.HELPER));

  const totalHeadcount = masterCount + painterCount + helperCount;
  const dailyCrewCost = (masterCount * masterWage) + (painterCount * painterWage) + (helperCount * helperWage);

  const blendedWage = totalHeadcount > 0
    ? Math.round((dailyCrewCost / totalHeadcount) * 100) / 100
    : DEFAULT_TRADE_CREW_WAGES.PAINTER;

  return {
    blendedWage,
    totalHeadcount,
    masterCount,
    painterCount,
    helperCount,
    dailyCrewCost,
  };
}

/**
 * Normalizes weight percentages so they strictly sum to 100.0%
 */
function normalizeStageWeights(weights: number[]): number[] {
  const sum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (sum <= 0) {
    const equal = Math.round((100 / (weights.length || 1)) * 10) / 10;
    return weights.map(() => equal);
  }
  let currentSum = 0;
  return weights.map((w, i) => {
    if (i === weights.length - 1) {
      return Math.max(1, Math.round((100 - currentSum) * 10) / 10);
    }
    const val = Math.round(((w / sum) * 100) * 10) / 10;
    currentSum += val;
    return val;
  });
}

/**
 * Step 3 & 4: Condition-Calibrated Stage Shift Allocation
 *
 * Decomposes trade into milestones based on site condition (New Site, Repaint/Rework, Deep Damage):
 * - Stage Labour Budget: L_stage = L_trade * (Stage Weight % / 100)
 * - Stage Target Shift Ceiling: S_stage = L_stage / W_blended
 * - Target Velocity Benchmark = Trade Surface Area (Sqft) / S_stage (sqft / man-shift)
 */
export function calibrateTradeStages(
  tradeCategory: TradeCategoryType | string,
  siteCondition: TradeSiteCondition | string,
  totalAreaSqft: number,
  tradeBudget: number,
  blendedWage: number,
  options?: {
    siteId?: string;
    orgId?: string;
    estimationSectionId?: string | null;
    specificationText?: string;
  }
): SiteTradeStagePlan[] {
  // Resolve best preset match
  let catKey: TradeCategoryType = 'Interior';
  if (tradeCategory in TRADE_STAGE_PRESETS) {
    catKey = tradeCategory as TradeCategoryType;
  } else {
    catKey = matchCategoryNameToTradeType(String(tradeCategory), options?.specificationText || '');
  }

  const presets = TRADE_STAGE_PRESETS[catKey] || TRADE_STAGE_PRESETS.Interior;
  const area = Math.max(0, Number(totalAreaSqft) || 0);
  const budget = Math.max(0, Number(tradeBudget) || 0);
  const wage = Math.max(1, Number(blendedWage) || DEFAULT_TRADE_CREW_WAGES.PAINTER);

  // 1. Calculate raw condition-adjusted weights
  const rawWeights = presets.map(p => {
    let w = p.baseWeightPct;
    if (siteCondition === 'Repaint_Rework') {
      w *= p.repaintingMultiplier;
    } else if (siteCondition === 'Deep_Damage_Seepage') {
      w *= p.deepDamageMultiplier;
    }
    return w;
  });

  const normalizedWeights = normalizeStageWeights(rawWeights);

  // 2. Build stage plans
  const stages: SiteTradeStagePlan[] = presets.map((preset, idx) => {
    const weightPct = normalizedWeights[idx];
    const allocatedStageBudget = Math.round((budget * (weightPct / 100)) * 100) / 100;
    
    // Shift ceiling: S_stage = L_stage / W_blended
    const targetShiftCeiling = wage > 0
      ? Math.max(0.5, Math.round((allocatedStageBudget / wage) * 10) / 10)
      : 1.0;

    // Planned velocity benchmark (sqft/shift)
    let plannedSqftPerShift = preset.plannedSqftPerShift;
    if (area > 0 && targetShiftCeiling > 0) {
      plannedSqftPerShift = Math.round((area / targetShiftCeiling) * 10) / 10;
    }

    const stageId = `stg-${Date.now().toString(36)}-${idx + 1}-${Math.random().toString(36).substring(2, 6)}`;

    return {
      id: stageId,
      org_id: options?.orgId || 'org-contractor-01',
      site_id: options?.siteId || 'site-temp',
      estimation_section_id: options?.estimationSectionId || null,
      trade_category: tradeCategory,
      site_condition: siteCondition,
      stage_name: preset.name,
      stage_order: idx + 1,
      total_area_sqft: area,
      stage_weight_pct: weightPct,
      planned_sqft_per_shift: plannedSqftPerShift,
      allocated_stage_budget: allocatedStageBudget,
      target_shift_ceiling: targetShiftCeiling,
      consumed_shifts: 0,
      consumed_wage: 0,
      progress_pct: 0,
      status: 'Pending',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  });

  return stages;
}

/**
 * Step 5: Live Execution Burn & Margin Guardrails
 *
 * Real-Time Margin Health Alert:
 * If S_consumed > S_stage while physical progress < 100%:
 * Profit Bleed (₹) = (S_consumed - S_stage) * W_blended
 */
export function evaluateStageRisk(
  targetShifts: number,
  consumedShifts: number,
  progressPct: number,
  blendedWage: number = DEFAULT_TRADE_CREW_WAGES.PAINTER
): TradeStageRiskEvaluation {
  const target = Math.max(0.1, Number(targetShifts) || 1);
  const consumed = Math.max(0, Number(consumedShifts) || 0);
  const progress = Math.max(0, Math.min(100, Number(progressPct) || 0));
  const wage = Math.max(1, Number(blendedWage) || DEFAULT_TRADE_CREW_WAGES.PAINTER);

  const varianceShifts = Math.round((target - consumed) * 10) / 10;
  const isOverburn = consumed > target;
  const overburnShifts = isOverburn ? Math.round((consumed - target) * 10) / 10 : 0;
  const isProfitBleed = isOverburn && progress < 100;
  const profitBleedAmount = isProfitBleed ? Math.round(overburnShifts * wage) : 0;

  let riskRating: 'Optimal' | 'Tight' | 'Profit Bleed Alert';
  let statusMessage: string;

  if (isProfitBleed) {
    riskRating = 'Profit Bleed Alert';
    statusMessage = `Exceeded target by ${overburnShifts} shifts (₹${profitBleedAmount.toLocaleString('en-IN')}). Ongoing shifts in this phase directly erode contractor profit margin.`;
  } else if (consumed >= target * 0.85 || (progress < 50 && consumed >= target * 0.7)) {
    riskRating = 'Tight';
    statusMessage = `Labor consumption is at ${Math.round((consumed / target) * 100)}% of ceiling. Strict supervision advised.`;
  } else {
    riskRating = 'Optimal';
    statusMessage = `On track. ${varianceShifts} allowable shifts remaining within allocated budget.`;
  }

  return {
    stageId: '',
    stageName: '',
    targetShifts: target,
    consumedShifts: consumed,
    progressPct: progress,
    varianceShifts,
    isOverburn,
    overburnShifts,
    isProfitBleed,
    profitBleedAmount,
    riskRating,
    statusMessage,
  };
}
