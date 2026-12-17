import { billingTotals, billingWeeks, invoiceHtml, isAdvance, noteText, paymentNote, receiptHtml } from './billing';
import type { ClientPaymentRow, SiteRow } from './logic';

const site = { id: 's', site_name: 'Sri Lakshmi', client_name: 'Lakshmi Builders', site_type: 'Labour-Based', client_rate_per_shift: 1050, total_budget: 0, address: null } as unknown as SiteRow;
const att = (date: string, shift: number, siteId = 's') => ({
  id: date + shift + siteId, labour_id: 'l', date, shift_count: shift, wage_for_day: 0, site_id: siteId, is_casual_work: false,
  org_id: 'o', user_id: 'u', notes: null, created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
});
const pay = (amount: number, date = '2026-11-21', notes: string | null = null) => ({ id: `p${amount}`, site_id: 's', amount, payment_date: date, payment_mode: 'GPay', transaction_ref: null, notes }) as unknown as ClientPaymentRow;

describe('billingWeeks', () => {
  const attendance = [att('2026-11-09', 10), att('2026-11-10', 10), att('2026-11-16', 20), att('2026-11-24', 5), att('2026-11-24', 9, 'other')];
  it('bills shifts × rate per week and applies payments oldest first', () => {
    const w = billingWeeks(site, attendance, [pay(30000)], '2026-11-27');
    expect(w.map((x) => [x.label, x.shifts, x.amount, x.status])).toEqual([
      ['9 – 15 Nov', 20, 21000, 'Paid'],
      ['16 – 22 Nov', 20, 21000, 'Part paid'],
      ['23 – 29 Nov', 5, 5250, 'This week'],
    ]);
    expect(w[1].received).toBe(9000);
    expect(billingTotals(site, w, [pay(30000)])).toMatchObject({ billed: 47250, received: 30000, due: 17250, inHand: 0 });
  });
  it('contract sites bill the budget', () => {
    const contract = { ...site, site_type: 'Contract', total_budget: 450000 } as SiteRow;
    expect(billingTotals(contract, [], [pay(250000)])).toMatchObject({ billed: 450000, received: 250000, due: 200000, shiftsCovered: null });
  });
  it('invoice escapes names', () => {
    const html = invoiceHtml({ ...site, client_name: '<Ravi & Co>' } as SiteRow, [], [], { name: 'Sri Maha' }, 'INV-1');
    expect(html).toContain('&lt;Ravi &amp; Co&gt;');
  });
  it('keeps an advance beyond the work billed as advance in hand', () => {
    const adv = pay(20000, '2026-11-08', 'Advance · before start');
    const w = billingWeeks(site, [att('2026-11-09', 8)], [adv], '2026-11-12');
    const t = billingTotals(site, w, [adv]);
    expect(t).toMatchObject({ billed: 8400, received: 20000, due: 0, inHand: 11600, advances: 20000, shiftsCovered: 11 });
    expect(w[0].status).toBe('Paid');
    expect(w[0].received).toBe(8400);
    const inv = invoiceHtml(site, w, [adv], { name: 'Sri Maha' }, 'INV-2');
    expect(inv).toContain('Advance in hand');
    expect(inv).toContain('Includes advance received');
    const r = receiptHtml(site, adv, t, { name: 'Sri Maha' }, 'RCPT-1');
    for (const part of ['Advance receipt', 'Lakshmi Builders', '₹20,000', 'Rupees Twenty Thousand Only', 'Sri Lakshmi', 'before start', '₹11,600']) expect(r).toContain(part);
  });
  it('marks advances in the payment note', () => {
    expect(paymentNote(true, '')).toBe('Advance');
    expect(paymentNote(true, ' first part ')).toBe('Advance · first part');
    expect(paymentNote(false, 'Advance · x')).toBe('x');
    expect(isAdvance({ notes: 'Advance · x' })).toBe(true);
    expect(isAdvance({ notes: 'Advanced cleaning' })).toBe(false);
    expect(isAdvance({ notes: null })).toBe(false);
    expect(noteText({ notes: 'Advance · first part' })).toBe('first part');
  });
});
