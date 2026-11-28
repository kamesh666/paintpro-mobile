jest.mock('@/data/supabase', () => ({ supabase: {} }));
import { aiToCategories } from './aiEstimate';

let n = 0;
const id = (p: string) => `${p}-${++n}`;

describe('AI measure → estimate', () => {
  it('recomputes net area from sizes instead of trusting the model', () => {
    const cats = aiToCategories({
      suggestedCategories: [
        { name: 'Interior Painting', ratePerSqft: 22, items: [{ name: 'Walls', lengthFt: 60, heightFt: 10, quantity: 1, sidesMultiplier: 1, deductionSqft: 53, netSqft: 9999 }] },
        { name: 'Ceiling Painting', ratePerSqft: 15, items: [] },
      ],
    }, id, 'Hall');
    expect(cats).toHaveLength(1);
    expect(cats[0].name).toBe('Interior Painting · Hall');
    expect(cats[0].items[0].net_sqft).toBe(547);
    expect(cats[0].subtotal_amount).toBe(547 * 22);
    expect(cats[0].items[0].category_id).toBe(cats[0].id);
  });

  it('drops junk numbers to safe defaults', () => {
    const cats = aiToCategories({ suggestedCategories: [{ items: [{ lengthFt: -5, heightFt: Number.NaN, quantity: 0 }] }] }, id);
    expect(cats[0].items[0]).toMatchObject({ length_ft: 0, height_ft: 0, quantity: 1, net_sqft: 0 });
    expect(cats[0].rate_per_sqft).toBe(0);
  });
});
