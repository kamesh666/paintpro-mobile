import { CATALOGUE_BRANDS, deltaE, hexToLab, loadBrandCatalogue } from '@shared/services/brandColourCatalogue';
import { LIKES, MOODS, ROOMS, labToHex, readLook, suggestSchemes, type PhotoLook } from './colourEngine';
import { matchScheme } from './colourIdeas';

/** A fake photo, 40 × 40: `at` gives the colour of each point (x and y are 0–1). */
function photo(at: (x: number, y: number) => string) {
  const n = 40, px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = at(x / n, y / n);
    px.set([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(255), (y * n + x) * 4);
  }
  return readLook(px, n, n);
}
const L = (hex: string) => hexToLab(hex)[0];
const strength = (hex: string) => Math.hypot(hexToLab(hex)[1], hexToLab(hex)[2]);
const hue = (hex: string) => (Math.atan2(hexToLab(hex)[2], hexToLab(hex)[1]) * 180) / Math.PI;
const wood: PhotoLook = { light: 'medium', keep: [{ hex: '#7A5230', share: 0.3 }] };
const any = { room: 'Living Room', mood: 'Any', like: 'Any' } as const;

describe('reading a photo', () => {
  it('keeps the floor and sofa, not the wall that will be painted', () => {
    const look = photo((x, y) => (y > 0.8 ? '#7A5230' : y > 0.55 && x > 0.3 && x < 0.7 ? '#2F4A7A' : '#7E9A70'));
    expect(look.keep).toHaveLength(2);
    expect(deltaE(hexToLab(look.keep[0].hex), hexToLab('#7A5230'))).toBeLessThan(2);
    expect(deltaE(hexToLab(look.keep[1].hex), hexToLab('#2F4A7A'))).toBeLessThan(2);
  });
  it('tells dark from bright', () => {
    expect(photo(() => '#2B2B2B').light).toBe('dark');
    expect(photo(() => '#F2F2F2').light).toBe('bright');
    expect(photo(() => '#808080')).toEqual({ light: 'medium', keep: [] });
  });
  it('refuses broken data', () => {
    expect(() => readLook(new Uint8Array(4), 40, 40)).toThrow();
  });
  it('converts Lab back to the same hex', () => {
    for (const h of ['#FFFFFF', '#000000', '#728D6D', '#B56B4F', '#2F4A7A']) expect(labToHex(hexToLab(h))).toBe(h);
  });
});

describe('suggesting schemes', () => {
  it('works from the colour in the photo', () => {
    const top = suggestSchemes(wood, any);
    expect(top[0].reason).toContain('already in the photo');
    expect(top).not.toEqual(suggestSchemes({ light: 'medium', keep: [] }, any));
  });
  it('keeps main walls light in a dark room, and lets the user overrule the photo', () => {
    for (const s of suggestSchemes({ ...wood, light: 'dark' }, any).slice(0, 3)) expect(L(s.colours.main)).toBeGreaterThan(90);
    expect(suggestSchemes({ ...wood, light: 'dark' }, { ...any, light: 'bright' })).toEqual(suggestSchemes({ ...wood, light: 'bright' }, any));
  });
  it('gives the colour asked for', () => {
    for (const s of suggestSchemes(wood, { ...any, like: 'Green' })) { expect(hue(s.colours.accent)).toBeGreaterThan(100); expect(hue(s.colours.accent)).toBeLessThan(180); }
    for (const s of suggestSchemes(wood, { ...any, like: 'Neutral' })) expect(strength(s.colours.accent)).toBeLessThan(8);
  });
  it('makes bold stronger than calm', () => {
    expect(strength(suggestSchemes(wood, { ...any, mood: 'Bold' })[0].colours.accent)).toBeGreaterThan(strength(suggestSchemes(wood, { ...any, mood: 'Calm' })[0].colours.accent) + 15);
  });
  it('ignores plants and sky outside, and suggests no ceiling', () => {
    const s = suggestSchemes({ light: 'bright', keep: [{ hex: '#3B7532', share: 0.4 }] }, { ...any, room: 'Exterior' });
    expect(s.every((x) => !x.colours.ceiling && !x.reason.includes('photo'))).toBe(true);
  });
  it('gives nine valid, different schemes for every choice, with three different names first', () => {
    for (const room of ROOMS) for (const mood of MOODS) for (const like of LIKES) {
      const s = suggestSchemes(wood, { room, mood, like });
      expect(new Set(s.map((x) => x.colours.main + x.colours.accent)).size).toBe(9);
      expect(new Set(s.slice(0, 3).map((x) => x.name)).size).toBe(3);
      for (const x of s) for (const h of Object.values(x.colours)) expect(h).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
  it('finds a close main wall shade in every brand', async () => {
    const all = await loadBrandCatalogue();
    for (const { brand } of CATALOGUE_BRANDS) for (const room of ['Hall', 'Exterior'] as const)
      for (const s of suggestSchemes(wood, { ...any, room })) expect(matchScheme(s.colours, all, brand, room)[0].deltaE).toBeLessThan(8);
  });
});
