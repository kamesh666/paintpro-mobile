import { nextQuoteNumber, quickTotals } from './quickEstimates';

jest.mock('@/data/kvStore', () => ({ __esModule: true, default: { getItemSync: () => null, setItem: () => Promise.resolve() } }));
jest.mock('@/data/ids', () => ({ newId: (p: string) => `${p}-1` }));

describe('quick estimates', () => {
  const day = new Date(2026, 11, 15);

  it('numbers quotes per day', () => {
    expect(nextQuoteNumber([], day)).toBe('Q-261215-01');
    expect(nextQuoteNumber([{ number: 'Q-261215-01' }, { number: 'Q-261215-04' }, { number: 'Q-261214-09' }], day)).toBe('Q-261215-05');
  });

  it('totals area × rate, less discount, plus GST', () => {
    const t = quickTotals({
      discount: 1000, tax: 18,
      categories: [{ id: 'c', name: 'Interior', rate_per_sqft: 20, rate_unit: 'sqft', mode: 'summary', summary_area_sqft: 1200, multiplier_factor: 1, items: [], total_sqft: 0, subtotal_amount: 0 }],
    });
    expect(t.gross_amount).toBe(24000);
    expect(t.tax_amount).toBe(4140); // 18% of 23,000
    expect(t.final_estimate_total).toBe(27140);
  });
});
