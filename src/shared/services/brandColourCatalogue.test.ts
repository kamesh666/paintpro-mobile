import {
  deltaE,
  findCatalogueColour,
  findClosestInOtherBrands,
  normaliseBrand,
  hexToLab,
  parseCatalogue,
  parseHexQuery,
  searchCatalogue,
  type RawCatalogue,
} from './brandColourCatalogue';

const raw: RawCatalogue = {
  version: 'test',
  brands: ['Asian Paints', 'Nippon', 'Dulux'],
  families: ['', 'Off Whites', 'Off White', 'Blues'],
  groups: ['Whites & Off-Whites', 'Cool Blues & Teals'],
  rows: [
    [0, '9436', 'Air Breeze', 'F3EDE8', 1, 0],
    [0, '7944', 'Deep Teal', '184F5A', 3, 1],
    [0, '8108', 'Button Rose', 'F2E4DF', 1, 0],
    [1, 'NP OW 1001 P', 'Whispering White', 'FBF6E7', 2, 0],
    [1, 'NP BGG 1568 P', 'Norse Blue', '0083AA', 3, 1],
    [2, '2951686', 'Breeze Teal', '1A505B', 0, 1],
  ],
};
const all = parseCatalogue(raw);

describe('parseCatalogue', () => {
  it('expands compact rows into colours with # hex and lab values', () => {
    expect(all).toHaveLength(6);
    expect(all[0]).toMatchObject({ brand: 'Asian Paints', code: '9436', name: 'Air Breeze', hex: '#F3EDE8' });
    expect(all[0].lab[0]).toBeGreaterThan(90);
  });

  it('keeps ids unique when a brand reuses a code', () => {
    const dup = parseCatalogue({ ...raw, rows: [raw.rows[0], [0, '9436', 'Air Breeze', 'EEEEEE', 1, 0]] });
    expect(new Set(dup.map(c => c.id)).size).toBe(2);
  });
});

describe('searchCatalogue', () => {
  it('returns everything for an empty query', () => {
    expect(searchCatalogue(all, { query: '  ' }).items).toHaveLength(6);
  });

  it('ranks an exact code match first', () => {
    const { items } = searchCatalogue(all, { query: '7944' });
    expect(items[0].name).toBe('Deep Teal');
  });

  it('matches every word of a multi-word query', () => {
    const names = searchCatalogue(all, { query: 'teal deep' }).items.map(c => c.name);
    expect(names).toEqual(['Deep Teal']);
  });

  it('finds codes typed without spaces', () => {
    expect(searchCatalogue(all, { query: 'ow1001' }).items[0].name).toBe('Whispering White');
  });

  it('ranks name-prefix matches above mid-word matches', () => {
    const names = searchCatalogue(all, { query: 'breeze' }).items.map(c => c.name);
    expect(names[0]).toBe('Breeze Teal');
    expect(names).toContain('Air Breeze');
  });

  it('filters by brand and family group', () => {
    expect(searchCatalogue(all, { brands: ['Nippon'] }).items).toHaveLength(2);
    expect(searchCatalogue(all, { group: 'Cool Blues & Teals' }).items).toHaveLength(3);
    expect(searchCatalogue(all, { brands: ['Asian Paints'], group: 'Cool Blues & Teals' }).items).toHaveLength(1);
  });

  it('sorts by closeness when the query is a hex code', () => {
    const res = searchCatalogue(all, { query: '#184F5B' });
    expect(res.byHex).toBe(true);
    expect(res.items[0].name).toBe('Deep Teal');
    expect(res.items[1].name).toBe('Breeze Teal');
  });
});

describe('parseHexQuery', () => {
  it('accepts 3 and 6 digit hex with or without #', () => {
    expect(parseHexQuery('#fff')).toBe('#FFFFFF');
    expect(parseHexQuery('184f5a')).toBe('#184F5A');
    expect(parseHexQuery('9436')).toBeNull();
    expect(parseHexQuery('teal')).toBeNull();
  });
});

describe('colour matching', () => {
  it('gives zero difference for identical colours', () => {
    expect(deltaE(hexToLab('#184F5A'), hexToLab('#184F5A'))).toBe(0);
  });

  it('finds the closest shade in each other brand', () => {
    const teal = all.find(c => c.name === 'Deep Teal')!;
    const matches = findClosestInOtherBrands(teal, all);
    expect(matches.map(m => m.colour.brand)).not.toContain('Asian Paints');
    expect(matches[0].colour.name).toBe('Breeze Teal');
    expect(matches[0].deltaE).toBeLessThan(3);
  });
});

describe('findCatalogueColour', () => {
  it('maps app brand spellings to catalogue brands', () => {
    expect(normaliseBrand('Berger Paints')).toBe('Berger');
    expect(normaliseBrand('Nerolac (Kansai)')).toBe('Nerolac');
    expect(normaliseBrand('Dulux (AkzoNobel)')).toBe('Dulux');
    expect(normaliseBrand('Birla White')).toBe('Birla White');
  });

  it('finds a colour by brand and code, ignoring spaces and case', () => {
    expect(findCatalogueColour(all, { brand: 'Nippon Paint', code: 'np ow1001p' })?.name).toBe('Whispering White');
    expect(findCatalogueColour(all, { brand: 'Asian Paints', code: '7944' })?.hex).toBe('#184F5A');
  });

  it('falls back to the shade name and does not match across brands', () => {
    expect(findCatalogueColour(all, { brand: 'Asian Paints', code: 'X999', name: 'air breeze' })?.code).toBe('9436');
    expect(findCatalogueColour(all, { brand: 'Dulux', code: '7944' })).toBeUndefined();
    expect(findCatalogueColour(all, { brand: 'Asian Paints' })).toBeUndefined();
  });
});
