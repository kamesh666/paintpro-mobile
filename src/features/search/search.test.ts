import { matchScore, searchAll, type SearchSources } from './search';

const src = (over: Partial<SearchSources> = {}): SearchSources => ({
  sites: [
    { id: 's1', site_name: 'Kumar Residence', client_name: 'Mr. Kumar', address: 'Anna Nagar', status: 'Ongoing', site_type: 'Contract' },
    { id: 's2', site_name: 'Lakshmi Towers', client_name: 'Lakshmi Builders', address: null, status: 'Completed', site_type: 'Labour-Based' },
  ],
  workers: [
    { id: 'l1', name: 'Ravi Kumar', phone_number: '98765 43210', role: 'Painter', is_active: true },
    { id: 'l2', name: 'Bala', phone_number: '90000 11111', role: 'Helper', is_active: false },
  ],
  tools: [{ key: 'materials', label: 'Materials', items: ['Cross-site inventory'], href: '/more/materials' }],
  materials: [{ key: 'putty|bag', name: 'Wall putty', unit: 'Bag', brand: 'Birla', category: 'Putty', qty: 45, siteCount: 1, onlySiteId: 's1' }],
  payments: [{ id: 'p1', site_id: 's2', amount: 20000, payment_date: '2026-12-01', payment_mode: 'GPay', transaction_ref: 'UPI123', notes: 'Advance' }],
  shades: [{ id: 'ap7264', brand: 'Asian Paints', code: '7264', name: 'Ivory Pearl', hex: '#EEE6D0' }],
  siteName: (id) => (id === 's2' ? 'Lakshmi Towers' : 'Kumar Residence'),
  ...over,
});

describe('search', () => {
  it('needs every word, and ranks a title that starts with the query first', () => {
    expect(matchScore('kumar res', ['Kumar Residence'])).toBeGreaterThan(0);
    expect(matchScore('kumar tower', ['Kumar Residence'])).toBe(0);
    expect(matchScore('kumar', ['Kumar Residence'])).toBeGreaterThan(matchScore('kumar', ['Ravi Kumar']));
  });

  it('finds projects, workers, materials, payments and shades, grouped', () => {
    const g = searchAll('kumar', src());
    expect(g.map((x) => x.kind)).toEqual(['site', 'worker']);
    expect(g[0].hits[0].title).toBe('Kumar Residence');
    expect(searchAll('9876543210', src())[0].hits[0].title).toBe('Ravi Kumar');
    expect(searchAll('putty', src())[0]).toMatchObject({ kind: 'material', hits: [{ href: { pathname: '/sites/[id]', params: { id: 's1', tab: 'Materials' } } }] });
    expect(searchAll('20000', src())[0].hits[0]).toMatchObject({ kind: 'payment', title: '₹20,000 · Lakshmi Towers' });
    expect(searchAll('advance', src()).map((x) => x.kind)).toEqual(['payment']);
    expect(searchAll('7264', src())[0].hits[0]).toMatchObject({ kind: 'shade', swatch: '#EEE6D0' });
    expect(searchAll('inventory', src())[0].kind).toBe('tool');
  });

  it('ignores one-letter queries and caps each group', () => {
    expect(searchAll('k', src())).toEqual([]);
    const many = src({ workers: Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, name: `Raju ${i}`, phone_number: '', role: 'Painter', is_active: true })) });
    const g = searchAll('raju', many);
    expect(g[0].hits).toHaveLength(5);
    expect(g[0].more).toBe(3);
  });
});
