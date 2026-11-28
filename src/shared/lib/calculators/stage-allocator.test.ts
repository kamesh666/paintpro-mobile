import { adjustWeightsForCondition, normalizeWeights } from './stage-allocator';

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 10) / 10;

describe('normalizeWeights', () => {
  it('scales weights to sum to 100', () => {
    const w = normalizeWeights([1, 1, 2]);
    expect(sum(w)).toBe(100);
    expect(w[2]).toBeCloseTo(50, 0);
  });

  it('splits evenly when all weights are zero', () => {
    expect(normalizeWeights([0, 0, 0, 0])).toEqual([25, 25, 25, 25]);
  });

  it('ignores negative weights', () => {
    expect(sum(normalizeWeights([-5, 50, 50]))).toBe(100);
  });
});

describe('adjustWeightsForCondition', () => {
  const stages = [
    { name: 'Cleaning', baseWeight: 10 },
    { name: 'Crack repair', baseWeight: 10 },
    { name: 'Primer', baseWeight: 40 },
    { name: 'Finish coat', baseWeight: 40 },
  ];

  it('keeps proportions for new construction', () => {
    expect(adjustWeightsForCondition(stages, 'New Construction' as never)).toEqual([10, 10, 40, 40]);
  });

  it('raises cleaning weight for old repaint', () => {
    const w = adjustWeightsForCondition(stages, 'Old Repaint' as never);
    expect(w[0]).toBeGreaterThan(10);
    expect(sum(w)).toBe(100);
  });

  it('raises crack repair weight for crack rework', () => {
    const w = adjustWeightsForCondition(stages, 'Damage / Crack Rework' as never);
    expect(w[1]).toBeGreaterThan(w[0]);
    expect(sum(w)).toBe(100);
  });
});
