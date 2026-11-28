import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/data/supabase';
import type { MeasurementCategory } from '@shared/types';

/** What the ai-estimate-measurements function returns (web AiMeasurementEstimateResponse['data']). */
export interface AiEstimate {
  roomName?: string;
  estimatedDimensions?: { lengthFt?: number; widthFt?: number; heightFt?: number; floorAreaSqft?: number; perimeterFt?: number };
  surfaceCondition?: { condition?: string; detectedIssues?: string[]; recommendedPrepSteps?: string[] };
  suggestedCategories?: {
    name?: string; specification?: string; ratePerSqft?: number;
    items?: { name?: string; lengthFt?: number; heightFt?: number; quantity?: number; sidesMultiplier?: number; deductionSqft?: number; netSqft?: number; notes?: string }[];
  }[];
  summary?: { totalNetPaintableSqft?: number; estimatedContractorCost?: number; estimatedDaysRequired?: number; crewSizeRecommended?: number; confidenceScore?: number; aiAnalysisNotes?: string };
}

const n = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const s = (v: unknown, d = '') => (typeof v === 'string' ? v.slice(0, 200) : d);

/**
 * Turn the AI answer into estimate work items, detailed mode. Net area is recomputed from the
 * dimensions (the same formula as the estimate tab) rather than trusted from the model; the
 * AI's totals are only used to fill nothing in.
 */
export function aiToCategories(ai: AiEstimate, newId: (p: string) => string, room?: string): MeasurementCategory[] {
  return (ai.suggestedCategories ?? []).slice(0, 8).map((c) => {
    const id = newId('cat');
    const items = (c.items ?? []).slice(0, 20).map((it) => {
      const length_ft = n(it.lengthFt), height_ft = n(it.heightFt), quantity = n(it.quantity, 1) || 1, sides_multiplier = n(it.sidesMultiplier, 1) || 1;
      const deduction_sqft = n(it.deductionSqft);
      return {
        id: newId('item'), category_id: id, name: s(it.name, 'Area'), length_ft, height_ft, quantity, sides_multiplier, deduction_sqft,
        net_sqft: Math.max(0, length_ft * height_ft * quantity * sides_multiplier - deduction_sqft), notes: s(it.notes) || undefined,
      };
    });
    const total = items.reduce((a, i) => a + i.net_sqft, 0);
    const rate = n(c.ratePerSqft);
    return {
      id, name: `${s(c.name, 'Painting')}${room ? ` · ${room}` : ''}`, rate_per_sqft: rate, rate_unit: 'sqft', mode: 'detailed',
      specification: s(c.specification) || undefined, items, total_sqft: total, subtotal_amount: total * rate,
      notes: 'From photo (AI). Check the sizes on site.',
    } as MeasurementCategory;
  }).filter((c) => c.items.length > 0);
}

export class AiNotReady extends Error {}

export async function measureFromPhoto(input: { base64: string; roomType: string; height: number; qualityTier: string }): Promise<AiEstimate> {
  const { data, error } = await supabase.functions.invoke('ai-estimate-measurements', {
    body: { image: `data:image/jpeg;base64,${input.base64}`, roomType: input.roomType, standardCeilingHeight: input.height, qualityTier: input.qualityTier },
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const status = error.context?.status as number | undefined;
      let msg = '';
      try { msg = ((await error.context.json()) as { error?: string }).error ?? ''; } catch { /* not JSON */ }
      if (status === 404 || status === 503) throw new AiNotReady('AI measuring is not set up on the server yet. Measure manually for now.');
      throw new Error(msg || 'AI measurement failed. Try again or measure manually.');
    }
    throw new Error('Could not reach the AI service. Check the internet and try again.');
  }
  const body = data as { success?: boolean; data?: AiEstimate; error?: string };
  if (!body?.success || !body.data) throw new Error(body?.error || 'AI measurement failed.');
  return body.data;
}
