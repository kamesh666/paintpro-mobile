import { hexToLab, loadBrandCatalogue, type BrandColour } from '@shared/services/brandColourCatalogue';
import { matchScheme, nearestShade, schemeText } from './colourIdeas';

const shade = (brand: string, code: string, hex: string): BrandColour =>
  ({ id: `${brand}|${code}`, brand, code, name: `Shade ${code}`, hex, brandFamily: '', group: '', haystack: '', compact: '', lab: hexToLab(hex) });
const list = [shade('A', '1', '#FFFFFF'), shade('A', '2', '#336699'), shade('B', '3', '#F0E6D2'), shade('B', '4', '#EFE4D0')];

describe('matching colours to real shades', () => {
  it('finds the closest shade, inside the chosen brand only', () => {
    expect(nearestShade('#F0E6D2', list, 'all')).toMatchObject({ shade: { code: '3' }, deltaE: 0 });
    expect(nearestShade('#F0E6D2', list, 'A')?.shade.code).toBe('1');
    expect(nearestShade('#F0E6D2', list, 'Nobody')).toBeNull();
  });

  it('never uses the main wall shade again for the accent', () => {
    const m = matchScheme({ main: '#F0E6D2', accent: '#F0E6D2', ceiling: '#FFFFFF', trim: '#FFFFFF' }, list, 'B', 'Bedroom');
    expect(m.map((x) => [x.part, x.shade.code])).toEqual([['main', '3'], ['accent', '4'], ['ceiling', '3'], ['trim', '3']]);
  });

  it('leaves the ceiling out for outside walls', () => {
    const m = matchScheme({ main: '#F0E6D2', accent: '#336699', ceiling: '#FFFFFF', trim: '#FFFFFF' }, list, 'all', 'Exterior');
    expect(m.map((x) => x.label)).toEqual(['Main walls', 'Highlights', 'Grills and borders']);
  });

  it('gives a real shade from the shipped catalogue for every brand', async () => {
    const all = await loadBrandCatalogue();
    for (const brand of new Set(all.map((c) => c.brand))) {
      const m = matchScheme({ main: '#E8DCC4', accent: '#728D6D', ceiling: '#FFFFFF', trim: '#F5F1EB' }, all, brand, 'Hall');
      expect(m).toHaveLength(4);
      for (const x of m) expect(all).toContain(x.shade);
      expect(m.every((x) => x.shade.brand === brand)).toBe(true);
    }
  });

  it('shares brand, name and code', () => {
    const m = matchScheme({ main: '#336699', accent: '#FFFFFF', trim: '#FFFFFF' }, list, 'A', 'Hall');
    expect(schemeText('Calm blue', 'Hall', m)).toContain('Main walls: A Shade 2 (2) #336699');
  });
});
