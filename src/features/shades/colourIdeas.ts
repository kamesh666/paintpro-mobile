import { deltaE, hexToLab, type BrandColour } from '@shared/services/brandColourCatalogue';
import { isOutside, type SchemeColours } from './colourEngine';

export type Part = 'main' | 'accent' | 'ceiling' | 'trim';

export interface MatchedShade { part: Part; label: string; wanted: string; shade: BrandColour; deltaE: number }

const PARTS: { part: Part; inside: string; outside: string }[] = [
  { part: 'main', inside: 'Main walls', outside: 'Main walls' },
  { part: 'accent', inside: 'Accent wall', outside: 'Highlights' },
  { part: 'ceiling', inside: 'Ceiling', outside: '' },
  { part: 'trim', inside: 'Doors and trim', outside: 'Grills and borders' },
];

/** The closest real shade to a hex, in one brand or (brand "all") in any. */
export function nearestShade(hex: string, all: BrandColour[], brand: string, skipId?: string): { shade: BrandColour; deltaE: number } | null {
  const target = hexToLab(hex);
  let best: { shade: BrandColour; deltaE: number } | null = null;
  for (const c of all) {
    if ((brand !== 'all' && c.brand !== brand) || c.id === skipId) continue;
    const d = deltaE(target, c.lab);
    if (!best || d < best.deltaE) best = { shade: c, deltaE: d };
  }
  return best;
}

/**
 * Turn a scheme's target colours into shades that can be ordered. The accent never lands on the same
 * shade as the main walls, which can happen when a brand has few colours in that range.
 */
export function matchScheme(colours: SchemeColours, all: BrandColour[], brand: string, roomType: string): MatchedShade[] {
  const outside = isOutside(roomType);
  const out: MatchedShade[] = [];
  for (const p of PARTS) {
    const wanted = colours[p.part];
    const label = outside ? p.outside : p.inside;
    if (!wanted || !label) continue;
    const hit = nearestShade(wanted, all, brand, p.part === 'accent' ? out[0]?.shade.id : undefined);
    if (hit) out.push({ part: p.part, label, wanted, ...hit });
  }
  return out;
}

/** Plain text for WhatsApp and the share sheet. */
export function schemeText(name: string, roomType: string, shades: MatchedShade[]): string {
  return [
    `${name} · ${roomType}`,
    ...shades.map((s) => `${s.label}: ${s.shade.brand} ${s.shade.name}${s.shade.code ? ` (${s.shade.code})` : ''} ${s.shade.hex}`),
    'Test a sample on the wall before ordering.',
  ].join('\n');
}
