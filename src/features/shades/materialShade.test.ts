import { findCatalogueColour, loadBrandCatalogue } from '@shared/services/brandColourCatalogue';
import { hasShade, shadeText, suggestShades } from './materialShade';

it('describes a shade', () => {
  expect(shadeText({ shade_name: 'Patch of gourds', color_code: 'GG 7113' })).toBe('Patch of gourds, GG 7113');
  expect(shadeText({ shade_name: null, color_code: 'GG 7113' })).toBe('GG 7113');
  expect(hasShade({ shade_name: ' ', color_code: null })).toBe(false);
});

it('finds the colour and suggests the chosen brand first', async () => {
  const all = await loadBrandCatalogue();
  expect(findCatalogueColour(all, { brand: 'Birla Opus', code: 'gg7113' })?.hex).toBe('#BBD59D');
  const both = suggestShades(all, '7113', 'Birla Opus Paints');
  expect(both.length).toBeGreaterThan(1);
  expect(both[0]).toMatchObject({ brand: 'Birla Opus', code: 'GG 7113' });
  expect(suggestShades(all, '7113', 'Asian Paints')[0].brand).toBe('Asian Paints');
  expect(suggestShades(all, 'gourds', 'Other')[0].name).toBe('Patch of gourds');
  expect(suggestShades(all, 'g', 'Birla Opus')).toEqual([]);
});
