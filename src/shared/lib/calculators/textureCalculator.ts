import {
  TexturePreset,
  TextureEstimateRecord,
  SurfaceCondition,
  TextureMaterialRequirementItem,
} from '../../types/texture';

export interface TextureEstimateInput {
  preset: TexturePreset;
  length_ft: number;
  height_ft: number;
  quantity_walls?: number;
  deduction_sqft?: number;
  surface_condition: SurfaceCondition;
  billing_rate_per_sqft?: number;
  material_safety_buffer_pct?: number; // e.g. 10%
  artisan_wage_per_shift?: number;
  helper_wage_per_shift?: number;
  site_id?: string | null;
  site_name?: string;
  client_name?: string;
  engineer_builder_name?: string;
  wall_location_name?: string;
  base_coat_shade_code?: string;
  base_coat_shade_name?: string;
  base_coat_hex?: string;
  effect_topcoat_shade_code?: string;
  effect_topcoat_shade_name?: string;
  effect_topcoat_hex?: string;
  complementary_wall_hex?: string;
  complementary_wall_name?: string;
  notes?: string;
}

/**
 * Recommends optimal pack combinations for paint materials (e.g. 20L, 4L, 1L)
 */
function getPackRecommendation(liters: number): string {
  if (liters <= 1) return '1 × 1L can';
  if (liters <= 4) return `${Math.ceil(liters)} × 1L can(s) or 1 × 4L bucket`;
  
  const drums20L = Math.floor(liters / 20);
  const remAfter20 = liters % 20;
  const buckets4L = Math.floor(remAfter20 / 4);
  const cans1L = Math.ceil(remAfter20 % 4);

  const parts: string[] = [];
  if (drums20L > 0) parts.push(`${drums20L} × 20L Drum`);
  if (buckets4L > 0) parts.push(`${buckets4L} × 4L Bucket`);
  if (cans1L > 0) parts.push(`${cans1L} × 1L Can`);

  return parts.length > 0 ? parts.join(' + ') : `${Math.ceil(liters)} Liters`;
}

/**
 * Calculates accurate multi-coat material requirements, artisan shifts, and contractor margin metrics
 */
export function calculateTextureEstimate(input: TextureEstimateInput): TextureEstimateRecord {
  const {
    preset,
    length_ft,
    height_ft,
    quantity_walls = 1,
    deduction_sqft = 0,
    surface_condition,
    material_safety_buffer_pct = 10,
    artisan_wage_per_shift = 1150, // Standard master texture applicator wage
    helper_wage_per_shift = 650, // Helper wage
    site_id = null,
    site_name = '',
    client_name = '',
    engineer_builder_name = '',
    wall_location_name = 'Accent Feature Wall',
    base_coat_shade_code,
    base_coat_shade_name,
    base_coat_hex = preset.visualParams.defaultBaseColor,
    effect_topcoat_shade_code,
    effect_topcoat_shade_name,
    effect_topcoat_hex = preset.visualParams.defaultTopcoatColor,
    complementary_wall_hex = preset.visualParams.defaultComplementaryColor,
    complementary_wall_name = preset.complementaryShades[0]?.shadeName || 'Complementary White/Grey',
    notes,
  } = input;

  const gross_sqft = Math.max(0, length_ft * height_ft * quantity_walls);
  const net_area_sqft = Math.max(1, Math.round((gross_sqft - deduction_sqft) * 100) / 100);

  // Surface Condition multipliers
  let surfaceMaterialMultiplier = 1.0;
  let surfaceLabourDaysMultiplier = 1.0;

  if (surface_condition === 'Uneven / Rough Plaster (Skim Coat Needed)') {
    surfaceMaterialMultiplier = 1.25; // Extra primer & leveling compound
    surfaceLabourDaysMultiplier = 1.35; // Extra day for Level 5 skim putty & sanding
  } else if (surface_condition === 'Exterior Cement Plaster') {
    surfaceMaterialMultiplier = 1.15; // Higher masonry porosity
    surfaceLabourDaysMultiplier = 1.15;
  } else if (surface_condition === 'Repaint Over Smooth Emulsion') {
    surfaceMaterialMultiplier = 0.95; // Less primer absorption
    surfaceLabourDaysMultiplier = 1.0;
  }

  // Calculate Coat-by-Coat Materials
  const bufferFactor = 1 + material_safety_buffer_pct / 100;
  const material_items: TextureMaterialRequirementItem[] = preset.formulationCoats.map((coat, idx) => {
    // Net quantity in Liters
    const rawLiters = (net_area_sqft * coat.recommendedCoats) / coat.coverageSqftPerLiter;
    const netQuantityRequired = Math.round(rawLiters * bufferFactor * surfaceMaterialMultiplier * 10) / 10;
    const totalCost = Math.round(netQuantityRequired * coat.materialCostPerLiter);

    return {
      id: `tex_mat_${preset.id}_${idx}_${Date.now()}`,
      coatStage: coat.stageType,
      productName: coat.productName,
      brand: coat.brand,
      netQuantityRequired,
      packRecommendation: getPackRecommendation(netQuantityRequired),
      unitPrice: coat.materialCostPerLiter,
      totalCost,
      coveragePerUnit: coat.coverageSqftPerLiter,
    };
  });

  const material_cost_subtotal = material_items.reduce((sum, item) => sum + item.totalCost, 0);

  // Tool depreciation & specialized masking/prep consumables
  // E.g. Blue masking tape rolls, sponge/plastic trowel wear, drop sheets
  const maskingRollsNeeded = Math.ceil((length_ft * 2 + height_ft * 2) / 100); // 1 roll per 100 running feet
  const maskingCost = maskingRollsNeeded * 180;
  const toolWearAllowance = Math.min(1200, Math.max(350, Math.round(net_area_sqft * 2.5)));
  const tools_and_consumables_cost = maskingCost + toolWearAllowance;
  const material_cost_total = material_cost_subtotal + tools_and_consumables_cost;

  // Artisan Labor Days Calculation
  const baselineProductivity = preset.crewDailyProductivitySqft || 140;
  const rawDays = (net_area_sqft / baselineProductivity) * surfaceLabourDaysMultiplier;
  const total_work_days_required = Math.max(1, Math.ceil(rawDays));

  const total_artisan_shifts_required = total_work_days_required;
  const total_helper_shifts_required = total_work_days_required;

  const labour_cost_total =
    total_artisan_shifts_required * artisan_wage_per_shift +
    total_helper_shifts_required * helper_wage_per_shift;

  // Commercials & Pricing
  const defaultRate = Math.round((preset.benchmarkRateMin + preset.benchmarkRateMax) / 2);
  const billing_rate_per_sqft = input.billing_rate_per_sqft || defaultRate;
  const total_client_billing = Math.round(net_area_sqft * billing_rate_per_sqft);

  // Total Contractor Cost & Margin
  const total_contractor_cost = material_cost_total + labour_cost_total;
  const gross_profit_amount = total_client_billing - total_contractor_cost;
  const gross_profit_margin_pct =
    total_client_billing > 0
      ? Math.round((gross_profit_amount / total_client_billing) * 1000) / 10
      : 0;

  const contractor_cost_per_sqft = Math.round((total_contractor_cost / net_area_sqft) * 100) / 100;
  const gross_profit_per_sqft = Math.round((gross_profit_amount / net_area_sqft) * 100) / 100;

  // Standard 3-Coat Emulsion Comparison (Benchmark: ₹16/sqft, ₹9.5 cost, ₹6.5 profit)
  const standard_emulsion_billing_rate = 16.0;
  const standard_emulsion_cost_rate = 9.5;
  const standard_emulsion_profit_amount = Math.round(
    net_area_sqft * (standard_emulsion_billing_rate - standard_emulsion_cost_rate)
  );
  const texture_profit_multiplier =
    standard_emulsion_profit_amount > 0
      ? Math.round((gross_profit_amount / standard_emulsion_profit_amount) * 10) / 10
      : 1;

  const recordId = `tex_est_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  return {
    id: recordId,
    user_id: 'usr-contractor-01',
    site_id,
    site_name: site_name || (site_id ? 'Linked Site' : 'Direct Proposal'),
    client_name: client_name || 'Homeowner / Client',
    engineer_builder_name,
    texture_id: preset.id,
    texture_name: preset.name,
    texture_brand: preset.brand,
    texture_category: preset.category,
    wall_location_name,
    length_ft,
    height_ft,
    quantity_walls,
    deduction_sqft,
    net_area_sqft,
    surface_condition,
    base_coat_shade_code,
    base_coat_shade_name,
    base_coat_hex,
    effect_topcoat_shade_code,
    effect_topcoat_shade_name,
    effect_topcoat_hex,
    complementary_wall_hex,
    complementary_wall_name,
    billing_rate_per_sqft,
    total_client_billing,
    material_safety_buffer_pct,
    material_items,
    material_cost_subtotal,
    tools_and_consumables_cost,
    material_cost_total,
    artisan_wage_per_shift,
    helper_wage_per_shift,
    crew_daily_productivity_sqft: baselineProductivity,
    total_artisan_shifts_required,
    total_helper_shifts_required,
    total_work_days_required,
    labour_cost_total,
    total_contractor_cost,
    gross_profit_amount,
    gross_profit_margin_pct,
    contractor_cost_per_sqft,
    gross_profit_per_sqft,
    standard_emulsion_billing_rate,
    standard_emulsion_profit_amount,
    texture_profit_multiplier,
    is_attached_to_site_estimate: false,
    notes,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}
