import { billingTotals, billingWeeks, invoiceHtml } from './billing';
import type { ClientPaymentRow, SiteRow } from './logic';

const site = { id: 's', site_name: 'Sri Lakshmi', client_name: 'Lakshmi Builders', site_type: 'Labour-Based', client_rate_per_shift: 1050, total_budget: 0, address: null } as unknown as SiteRow;
const att = (date: string, shift: number, siteId = 's') => ({
  id: date + shift + siteId, labour_id: 'l', date, shift_count: shift, wage_for_day: 0, site_id: siteId, is_casual_work: false,
  org_id: 'o', user_id: 'u', notes: null, created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
});
const pay = (amount: number, date = '2026-11-21') => ({ id: `p${amount}`, site_id: 's', amount, payment_date: date, payment_mode: 'GPay', transaction_ref: null }) as unknown as ClientPaymentRow;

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
    expect(billingTotals(site, w, [pay(30000)])).toEqual({ billed: 47250, received: 30000, due: 17250 });
  });
  it('contract sites bill the budget', () => {
    const contract = { ...site, site_type: 'Contract', total_budget: 450000 } as SiteRow;
    expect(billingTotals(contract, [], [pay(250000)])).toEqual({ billed: 450000, received: 250000, due: 200000 });
  });
  it('invoice escapes names', () => {
    const html = invoiceHtml({ ...site, client_name: '<Ravi & Co>' } as SiteRow, [], [], { name: 'Sri Maha' }, 'INV-1');
    expect(html).toContain('&lt;Ravi &amp; Co&gt;');
  });
});
