/** A material's shade (brand, name, code) and its colour from the brand catalogue. */
import { normaliseBrand, searchCatalogue, type BrandColour } from '@shared/services/brandColourCatalogue';

export type ShadeRef = { brand?: string | null; shade_name?: string | null; color_code?: string | null };

export const hasShade = (m: ShadeRef) => !!(m.shade_name?.trim() || m.color_code?.trim());

/** "Patch of gourds, GG 7113" for shared lists and screen readers. */
export const shadeText = (m: ShadeRef) => [m.shade_name?.trim(), m.color_code?.trim()].filter(Boolean).join(', ');

/** Catalogue shades for what was typed, the material's own brand first. */
export function suggestShades(all: BrandColour[], typed: string, brand: string, limit = 4): BrandColour[] {
  if (typed.trim().length < 2) return [];
  const found = searchCatalogue(all, { query: typed }).items;
  const own = normaliseBrand(brand);
  return [...found.filter((c) => c.brand === own), ...found.filter((c) => c.brand !== own)].slice(0, limit);
}
