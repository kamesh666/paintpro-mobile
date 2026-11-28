// ==============================================================================
// Royale Play & Exterior Texture Studio Domain Types
// ==============================================================================

export type TextureCategory =
  | 'Interior Royale Play'
  | 'Luxury Stucco & Italian Finishes'
  | 'Exterior Apex Duracast'
  | 'Metallic & Special Effects';

export type ArtisanSkillGrade =
  | 'Master Artisan'
  | 'Specialist Texture Painter'
  | 'Trained Applicator';

export type CoatStageType =
  | 'Primer / Undercoat'
  | 'Base Coat Emulsion'
  | 'Intermediate Texture Base'
  | 'Effect Topcoat / Glaze'
  | 'Protective Top Glaze / Wax';

export interface TextureFormulationCoat {
  id: string; // TEXT identifier e.g. 'coat_primer_01'
  stageType: CoatStageType;
  productName: string; // e.g. "Royale Primer Water-Based"
  brand: string; // e.g. "Asian Paints"
  coverageSqftPerLiter: number; // e.g. 120 (sqft/L)
  recommendedCoats: number; // e.g. 1 or 2
  dilutionRatio: string; // e.g. "10-15% with clean water" or "Ready-to-use (No Dilution)"
  flashOffTime: string; // e.g. "4 - 6 Hours"
  materialCostPerLiter: number; // e.g. 320 (INR)
  defaultShadeCode?: string; // e.g. "M004 Gold"
  defaultShadeName?: string; // e.g. "Imperial Gold"
  colorHex?: string; // e.g. "#D4AF37"
  isMandatory: boolean;
  notes?: string;
}

export interface ComplementaryShade {
  id: string;
  shadeCode: string; // e.g. "AP 7954"
  shadeName: string; // e.g. "Morning Frost"
  hexCode: string; // e.g. "#E3E8EC"
  brand: string; // e.g. "Asian Paints Royale"
  family: string; // e.g. "Cool Grey Harmony", "Warm Sand Contrast", "Rich Accent"
  recommendedUsage: string; // e.g. "3 Surrounding Body Walls and Ceiling"
}

export type TextureToolType =
  | 'Trowel'
  | 'Sponge'
  | 'Spatula'
  | 'Specialized Roller'
  | 'Buffing Pad'
  | 'Masking / Protection'
  | 'Sprayer / Hopper Gun'
  | 'Other';

export interface TextureToolItem {
  id: string; // TEXT identifier e.g. 'tool_trowel_marmorino'
  name: string; // e.g. "Italian Stainless Steel Trowel (240mm)"
  type: TextureToolType;
  required: boolean;
  description: string;
  estimatedCost: number; // INR
  linkedEquipmentId?: string; // Reference to EquipmentItem.id if in contractor fleet
}

export interface TextureApplicationStep {
  stepNumber: number;
  phase: 'Surface Prep' | 'Undercoat' | 'Base Application' | 'Texture Patterning' | 'Finishing & Waxing';
  title: string;
  instruction: string;
  proTip: string;
  dryingTimeHours: number;
}

export interface VisualizerShaderParams {
  bumpDepth: number; // 0.1 to 1.0 (relief depth)
  specularSheen: number; // 0.1 to 1.0 (metallic gloss reflection)
  flakeDensity: number; // 0.0 to 1.0 (metallic flakes)
  microGrainNoise: number; // 0.1 to 1.0 (plaster grit / stone roughness)
  patternStyle: 'safari_flakes' | 'marmorino_marble' | 'dune_swirls' | 'metallic_spatula' | 'duracast_rough' | 'dholpur_stone' | 'infinitex_wave' | 'crossway_groove' | 'baroque_stencil' | 'calce_linen';
  defaultBaseColor: string; // Hex e.g. "#2B4C7E"
  defaultTopcoatColor: string; // Hex e.g. "#D4AF37"
  defaultComplementaryColor: string; // Hex e.g. "#EBEAE4"
}

export interface TexturePreset {
  id: string; // TEXT identifier e.g. 'tex_safari'
  name: string; // e.g. "Royale Play Safari (Metallic Flakes)"
  brand: string; // e.g. "Asian Paints"
  category: TextureCategory;
  tagline: string; // e.g. "Exotic dual-tone metallic flake finish reminiscent of African savannah"
  benchmarkRateMin: number; // e.g. 55 (INR/sqft)
  benchmarkRateMax: number; // e.g. 75 (INR/sqft)
  benchmarkMaterialCostPerSqft: number; // e.g. 18.50
  artisanSkillGrade: ArtisanSkillGrade;
  crewDailyProductivitySqft: number; // e.g. 140 (sqft/day for 2-person crew)
  suitability: 'Interior Accent Walls' | 'Feature Headboards' | 'Exterior Facades' | 'High-End Villas & Lobbies';
  openTimeWindowMinutes: number; // Working window before glaze sets (e.g. 15-20 min)
  formulationCoats: TextureFormulationCoat[];
  complementaryShades: ComplementaryShade[];
  toolChecklist: TextureToolItem[];
  applicationSteps: TextureApplicationStep[];
  visualParams: VisualizerShaderParams;
  thumbnailGradient: string;
}

// ------------------------------------------------------------------------------
// Visualizer Environments & Lighting
// ------------------------------------------------------------------------------

export type VisualizerSceneId =
  | 'living_room_accent'
  | 'master_bed_suite'
  | 'luxury_dining'
  | 'exterior_villa_facade';

export type LightingPreset =
  | 'daylight'
  | 'warm_evening'
  | 'raking_graze'
  | 'accent_spotlight';

export interface VisualizerScene {
  id: VisualizerSceneId;
  name: string;
  type: 'interior' | 'exterior';
  description: string;
  defaultLightPreset: LightingPreset;
}

// ------------------------------------------------------------------------------
// Dynamic Sqft Estimate & Site Proposal Attachment
// ------------------------------------------------------------------------------

export type SurfaceCondition =
  | 'Smooth Fresh Putty (Level 5)'
  | 'Repaint Over Smooth Emulsion'
  | 'Uneven / Rough Plaster (Skim Coat Needed)'
  | 'Exterior Cement Plaster';

export interface TextureMaterialRequirementItem {
  id: string;
  coatStage: CoatStageType;
  productName: string;
  brand: string;
  netQuantityRequired: number; // Liters or Kg
  packRecommendation: string; // e.g. "1 x 4L + 1 x 1L"
  unitPrice: number;
  totalCost: number;
  coveragePerUnit: number;
}

export interface TextureEstimateRecord {
  id: string; // TEXT primary key e.g. 'tex_est_1741798200_abc'
  org_id?: string;
  user_id: string;
  site_id?: string | null; // Optional link to Site.id
  site_name?: string;
  client_name?: string;
  engineer_builder_name?: string;

  // Texture details
  texture_id: string; // References TexturePreset.id
  texture_name: string;
  texture_brand: string;
  texture_category: TextureCategory;
  wall_location_name: string; // e.g. "Living Room TV Accent Wall"

  // Dimensions
  length_ft: number;
  height_ft: number;
  quantity_walls: number;
  deduction_sqft: number;
  net_area_sqft: number;
  surface_condition: SurfaceCondition;

  // Selected Colors
  base_coat_shade_code?: string;
  base_coat_shade_name?: string;
  base_coat_hex: string;
  effect_topcoat_shade_code?: string;
  effect_topcoat_shade_name?: string;
  effect_topcoat_hex: string;
  complementary_wall_hex: string;
  complementary_wall_name?: string;

  // Commercials & Pricing
  billing_rate_per_sqft: number; // e.g. 68.00 (INR)
  total_client_billing: number; // net_area_sqft * billing_rate_per_sqft

  // Material Calculations
  material_safety_buffer_pct: number; // default 10%
  material_items: TextureMaterialRequirementItem[];
  material_cost_subtotal: number;
  tools_and_consumables_cost: number;
  material_cost_total: number;

  // Artisan Labor Calculations
  artisan_wage_per_shift: number; // e.g. 1100 (Master Painter)
  helper_wage_per_shift: number; // e.g. 650 (Helper)
  crew_daily_productivity_sqft: number; // e.g. 140
  total_artisan_shifts_required: number;
  total_helper_shifts_required: number;
  total_work_days_required: number;
  labour_cost_total: number;

  // Profitability Analysis
  total_contractor_cost: number; // materials + tools + labour
  gross_profit_amount: number; // billing - contractor cost
  gross_profit_margin_pct: number; // (gross_profit_amount / total_client_billing) * 100
  contractor_cost_per_sqft: number;
  gross_profit_per_sqft: number;

  // Regular Emulsion Benchmark Comparison (for contractor pitch)
  standard_emulsion_billing_rate: number; // e.g. 16.00 (INR/sqft)
  standard_emulsion_profit_amount: number;
  texture_profit_multiplier: number; // e.g. 3.4x

  // Status & Attachment
  is_attached_to_site_estimate: boolean;
  site_measurement_category_id?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}
