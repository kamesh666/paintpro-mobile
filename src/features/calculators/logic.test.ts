import { concrete, steel, tiles } from './logic';

describe('calculators', () => {
  it('steel: 24 bars of 12 mm × 3.2 m', () => {
    const r = steel({ dia: 12, bars: 24, length: 3.2 });
    expect(r.kgPerM).toBeCloseTo(0.889, 3);
    expect(r.totalLength).toBeCloseTo(76.8);
    expect(r.kg).toBeCloseTo(68.27, 2);
    expect(r.labour).toBeCloseTo(r.kg * 9);
  });

  it('tiles: 14 × 12 ft room in 2 × 2 ft with 7% wastage', () => {
    const r = tiles({ size: 's2', length: 14, width: 12, wastagePct: 7 });
    expect(r.area).toBe(168);
    expect(r.count).toBe(45); // 168 × 1.07 = 179.76 sqft ÷ 4
    expect(r.boxes).toBe(12);
    expect(r.adhesiveBags).toBe(5);
  });

  it('concrete: 6 × 4.5 × 0.13 m slab in M20', () => {
    const r = concrete({ grade: 'M20', length: 6, width: 4.5, depth: 0.13 });
    expect(r.volume).toBeCloseTo(3.51);
    expect(r.bags).toBeCloseTo(28.31, 1); // 3.51 × 1.54 ÷ 5.5 × 28.8
    expect(r.mix).toBe('1 : 1.5 : 3');
  });
});
