import { calculateMeasurementTotals, newCategory } from '@/features/sites/estimate';
import { addToCategories, estimateLines, itemArea, itemLine, newItem, newOpening, openingArea, sqftSummary, sqftTotals, type SqftItem } from './sqft';

let n = 0;
const id = (p: string) => `${p}${++n}`;

describe('sq ft calculator', () => {
  it('measures a room: four walls less its openings, plus ceiling', () => {
    const room = newItem('room', 'r1', 1); // 12 × 10 × 10, a 3×7 door and a 4×4 window, ceiling
    expect(itemArea(room)).toMatchObject({ walls: 440 - 21 - 16, ceiling: 120, deducted: 37, total: 523 });
  });

  it('takes off openings of your own size and number', () => {
    const room: SqftItem = { ...newItem('room', 'r', 1), openings: [{ id: 'o', label: 'Arch', w: 5, h: 7.5, count: 2 }, { ...newOpening('v'), label: 'Vent', w: 2, h: 1.5 }] };
    expect(openingArea(room)).toBe(75 + 3);
    expect(itemArea(room).walls).toBe(440 - 78);
  });

  it('repeats a room by count and can leave the ceiling out', () => {
    expect(itemArea({ ...newItem('room', 'r', 1), count: 2, ceiling: false, openings: [] })).toMatchObject({ walls: 880, ceiling: 0, total: 880 });
  });

  it('never takes off more than the wall', () => {
    expect(itemArea({ ...newItem('room', 'r', 1), l: 1, w: 1, h: 1 }).walls).toBe(0);
  });

  it('measures doors, windows, grills, gates and custom surfaces with a factor', () => {
    expect(itemArea({ ...newItem('door', 'd', 1), count: 3 }).enamel).toBe(3 * 7 * 3 * 2.4);
    expect(itemArea({ ...newItem('grill', 'g', 1), factor: 2 }).enamel).toBe(32);
    expect(itemArea({ ...newItem('other', 'x', 1), l: 30, w: 4, factor: 2 }).other).toBe(240);
  });

  it('adds it all up by kind of work', () => {
    const items = ['room', 'exterior', 'door', 'window', 'grill', 'gate', 'other'].map((k, i) => newItem(k as SqftItem['kind'], `i${i}`, 1));
    expect(sqftTotals(items)).toMatchObject({ walls: 403, ceiling: 120, exterior: 400, doorsWindows: 76, grillsGates: 76, other: 100, total: 1175 });
  });

  it('writes measurement-book lines and a summary', () => {
    expect(itemLine(newItem('room', 'r', 1))).toBe('Room 1: 2 × (12 + 10) × 10 − 37 (Door 3×7, Window 4×4) = 403 sq ft walls + 120 ceiling');
    expect(sqftSummary([newItem('room', 'r', 1)], 'Hall')).toContain('*Hall · 523 sq ft*');
  });
});

describe('sq ft into an estimate', () => {
  const items: SqftItem[] = [
    { ...newItem('room', 'r', 1), name: 'Hall', count: 2 },
    { ...newItem('exterior', 'e', 1), name: 'Front wall', openings: [{ id: 'o', label: 'Window', w: 4, h: 4, count: 2 }] },
    { ...newItem('door', 'd', 1), count: 3 },
    newItem('gate', 'g', 1),
  ];

  it('gives one estimate line per surface, with sides and deductions', () => {
    const lines = estimateLines(items);
    expect(lines.map((l) => `${l.work}:${l.item.name}`)).toEqual(['walls:Hall walls', 'ceiling:Hall ceiling', 'exterior:Front wall', 'doorsWindows:Door 1', 'grillsGates:Gate 1']);
    expect(lines[0].item).toMatchObject({ length_ft: 44, height_ft: 10, quantity: 2, deduction_sqft: 74, notes: 'Less Door 3×7, Window 4×4' });
    expect(lines[3].item).toMatchObject({ quantity: 3, sides_multiplier: 2.4 });
  });

  it('works out the same sq ft once in the estimate', () => {
    const cats = addToCategories([], items, id);
    const e = calculateMeasurementTotals({ categories: cats });
    expect(e.total_area_sqft).toBe(sqftTotals(items).total);
    expect(cats.map((c) => [c.name, c.mode, c.rate_per_sqft])).toEqual([
      ['Interior painting', 'detailed', 22], ['Ceiling', 'detailed', 12], ['Exterior painting', 'detailed', 26],
      ['Doors and windows', 'detailed', 20], ['Grills and gates', 'detailed', 18],
    ]);
  });

  it('adds to room-by-room work already there and leaves total-area work alone', () => {
    const roomByRoom = { ...newCategory('Interior painting', 'c1'), mode: 'detailed' as const, rate_per_sqft: 30, items: [{ id: 'x', category_id: 'c1', name: 'Bedroom', length_ft: 40, height_ft: 10, quantity: 1, sides_multiplier: 1, deduction_sqft: 0, net_sqft: 400 }] };
    const asTotal = { ...newCategory('Ceiling', 'c2'), summary_area_sqft: 500 };
    const cats = addToCategories([roomByRoom, asTotal], [newItem('room', 'r', 1)], id);
    expect(cats[0].items.map((i) => i.name)).toEqual(['Bedroom', 'Room 1 walls']);
    expect(cats[0].rate_per_sqft).toBe(30);
    expect(cats[1]).toMatchObject({ name: 'Ceiling', summary_area_sqft: 500, items: [] });
    expect(cats[2]).toMatchObject({ name: 'Ceiling · measured', mode: 'detailed' });
    expect(roomByRoom.items).toHaveLength(1); // the estimate passed in isn't changed
  });
});
