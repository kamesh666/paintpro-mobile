import { filterPainters, groupAdvances, maskAccount, painterLedger, phoneLinks, roleCounts, shiftsInMonth, whereToday } from './logic';
import type { AdvanceRow, PaymentRow } from '@/features/today/summary';

const lab = (id: string, name: string, role: string, over = {}) => ({
  id, name, role, daily_wage: 800, phone_number: '98765 43210', is_active: true, is_deleted: false, deleted_at: null,
  joined_date: '2026-01-01', notes: null, org_id: 'o', user_id: 'u', created_at: '', updated_at: '', ...over,
});
const att = (labour: string, date: string, shift: number, wage: number, site: string | null = 's1') => ({
  id: `${labour}-${date}`, labour_id: labour, date, shift_count: shift, wage_for_day: wage, site_id: site, is_casual_work: site === null,
  org_id: 'o', user_id: 'u', notes: null, created_at: '', stage_id: null, work_stage_id: null, work_stage_name: null,
});
const adv = (id: string, labour: string, amount: number, date: string, settled = false) =>
  ({ id, labour_id: labour, amount, date, is_settled: settled, payment_mode: 'Cash', reason: null, settled_in_payment_id: null, org_id: 'o', user_id: 'u', created_at: '' }) as AdvanceRow;

const labours = [
  lab('a', 'Murugan K', 'Master Painter', { phone_number: '+91 98000 00001' }), lab('b', 'Selvam R', 'Painter'),
  lab('c', 'Ravi M', 'Helper'), lab('d', 'Arun V', 'Painter', { is_active: false }), lab('e', 'Gone', 'Painter', { is_deleted: true }),
];

describe('painters list', () => {
  it('filters by role, search and inactive', () => {
    expect(filterPainters(labours, 'all', '').map((l) => l.id)).toEqual(['a', 'c', 'b']);
    expect(filterPainters(labours, 'Painter', '').map((l) => l.id)).toEqual(['b']);
    expect(filterPainters(labours, 'inactive', '').map((l) => l.id)).toEqual(['d', 'e']);
    expect(filterPainters(labours, 'all', 'sel').map((l) => l.id)).toEqual(['b']);
    expect(filterPainters(labours, 'all', '00001').map((l) => l.id)).toEqual(['a']);
  });
  it('counts active painters by role', () => {
    expect(roleCounts(labours)).toEqual([{ role: 'Helper', count: 1 }, { role: 'Master Painter', count: 1 }, { role: 'Painter', count: 1 }]);
  });
  it('knows where each painter is today', () => {
    const w = whereToday([att('a', '2026-11-27', 1, 950), att('b', '2026-11-27', 1, 800, null), att('c', '2026-11-27', 0, 0)]);
    expect(w.get('a')).toBe('s1');
    expect(w.get('b')).toBeNull();
    expect(w.has('c')).toBe(false);
  });
  it('masks bank accounts and builds phone links', () => {
    expect(maskAccount('123456784821')).toBe('•••• 4821');
    expect(maskAccount(null)).toBe('—');
    expect(phoneLinks('+91 98000 00001')).toEqual({ tel: 'tel:+919800000001', whatsapp: 'https://wa.me/919800000001', valid: true });
    expect(phoneLinks('123').valid).toBe(false);
  });
  it('counts shifts this month', () => {
    expect(shiftsInMonth([att('a', '2026-11-02', 1, 0), att('a', '2026-11-27', 1.5, 0), att('a', '2026-10-31', 1, 0)], 'a', '2026-11-27')).toBe(2.5);
  });
});

describe('painterLedger', () => {
  const murugan = lab('a', 'Murugan K', 'Master Painter', { daily_wage: 950 });
  it('owed now = this week wages minus advances; last week shows paid', () => {
    const attendance = [att('a', '2026-11-16', 1, 950), att('a', '2026-11-17', 1, 950), att('a', '2026-11-24', 1, 950), att('a', '2026-11-25', 1.5, 1425)];
    const payments = [{
      id: 'p1', labour_id: 'a', week_start_date: '2026-11-16', week_end_date: '2026-11-22', total_days_worked: 2, total_shifts_worked: 2,
      gross_salary: 1900, advances_deducted: 0, previous_pending_balance: 0, total_payable_amount: 1900, amount_paid: 1900,
      remaining_pending_balance: 0, net_salary_paid: 1900, payment_mode: 'Cash', payment_status: 'Paid', paid_date: '2026-11-22',
      notes: null, org_id: 'o', user_id: 'u', created_at: '',
    } as PaymentRow];
    const r = painterLedger({ labour: murugan, today: '2026-11-27', weeks: 2, attendance, advances: [adv('v', 'a', 1000, '2026-11-26')], payments });
    expect(r.owedNow).toBe(950 + 1425 - 1000);
    expect(r.lines[0]).toMatchObject({ weekStart: '2026-11-23', shifts: 2.5, status: 'To pay' });
    expect(r.lines[1]).toMatchObject({ weekStart: '2026-11-16', shifts: 2, amount: 1900, status: 'Paid', tone: 'ok' });
  });
});

describe('groupAdvances', () => {
  it('groups open advances by painter, biggest first', () => {
    const g = groupAdvances([adv('1', 'a', 2000, '2026-11-21'), adv('2', 'a', 2000, '2026-11-10'), adv('3', 'b', 2500, '2026-11-21'), adv('4', 'c', 500, '2026-11-01', true)], labours, false);
    expect(g.map((x) => [x.name, x.total])).toEqual([['Murugan K', 4000], ['Selvam R', 2500]]);
    expect(g[0].items.map((i) => i.id)).toEqual(['2', '1']);
    expect(groupAdvances([adv('4', 'c', 500, '2026-11-01', true)], labours, true)[0].name).toBe('Ravi M');
  });
});
