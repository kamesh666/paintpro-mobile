import { STARTER_KIT, linesToKit, listText, packQty, qtyText, scaleKit } from './kits';

describe('material kits', () => {
  it('rounds up to what is bought', () => {
    expect(packQty(4.2, 'L')).toBe(4.5);
    expect(packQty(4.5, 'L')).toBe(4.5);
    expect(packQty(60.2, 'L')).toBe(61);
    expect(packQty(2.1, 'Nos')).toBe(3);
    expect(packQty(0, 'Kg')).toBe(0);
  });

  it('uses the kit as written when it has no size', () => {
    const lines = scaleKit(STARTER_KIT, 4000);
    expect(lines.find((l) => l.name === 'Ext. Primer')?.qty).toBe(60);
  });

  it('scales paint and putty with area, not brushes or waste', () => {
    const kit = { ...STARTER_KIT, baseSqft: 2000 };
    const lines = scaleKit(kit, 3000);
    const q = (n: string) => lines.find((l) => l.name === n)?.qty;
    expect(q('Ext. Primer')).toBe(90);
    expect(q('Black enamel')).toBe(2.5); // 2.25 → 2½
    expect(q('2" brush')).toBe(3);
    expect(q('Waste')).toBe(0.25);
  });

  it('saves a written list as a kit for that area, dropping empty rows', () => {
    const lines = [...scaleKit(STARTER_KIT, null).slice(0, 2), { key: 'x', name: ' ', qty: 1, unit: 'L' as const, perArea: true, category: 'Other' }];
    const kit = linesToKit(lines, ' Interior ', 1500, 'kit_1', 'now');
    expect(kit).toMatchObject({ id: 'kit_1', name: 'Interior', baseSqft: 1500 });
    expect(kit.items).toHaveLength(2);
    expect(kit.items[0]).not.toHaveProperty('key');
  });

  it('writes fractions the way they are written on paper', () => {
    expect(qtyText(1.5)).toBe('1½');
    expect(qtyText(0.25)).toBe('¼');
    expect(qtyText(60)).toBe('60');
    expect(qtyText(2.4)).toBe('2.4');
  });

  it('writes a numbered WhatsApp list', () => {
    const t = listText({ siteName: 'Anna Nagar villa', date: '2026-12-24', lines: STARTER_KIT.items, note: 'Send by 9 am', by: 'Ravi', business: 'SM Painting' });
    expect(t).toContain('*Material list · Anna Nagar villa*');
    expect(t).toContain('1. Ext. Primer - 60 L');
    expect(t).toContain('12. 4" roller - 2 sets');
    expect(t).toContain('13. Black enamel - 1½ L');
    expect(t).toContain('18. Waste - ¼ kg');
    expect(t).toContain('Send by 9 am');
    expect(t).toContain('— Ravi · SM Painting');
  });
});
