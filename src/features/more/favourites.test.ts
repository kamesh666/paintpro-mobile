import { favourites, togglePin } from './favourites';

jest.mock('@/data/kvStore', () => ({ __esModule: true, default: { getItemSync: () => null, setItem: async () => {} } }));

describe('More favourites', () => {
  const all = ['painters', 'advances', 'materials', 'reports', 'shades', 'visualiser'];
  it('uses pins first, only tools you can use, at most four', () => {
    expect(favourites({ pins: ['reports', 'shades', 'gone'], opens: { painters: 9 } }, all)).toEqual({ keys: ['reports', 'shades'], mode: 'pinned' });
    expect(favourites({ pins: ['reports'], opens: {} }, ['painters']).mode).toBe('none');
  });
  it('falls back to the most opened tools (twice or more)', () => {
    expect(favourites({ pins: [], opens: { shades: 5, painters: 2, advances: 1, materials: 7, reports: 3, visualiser: 4 } }, all))
      .toEqual({ keys: ['materials', 'shades', 'visualiser', 'reports'], mode: 'used' });
    expect(favourites({ pins: [], opens: { shades: 1 } }, all).mode).toBe('none');
  });
  it('pins and unpins, dropping the oldest past four', () => {
    expect(togglePin(['a', 'b'], 'a')).toEqual(['b']);
    expect(togglePin(['a', 'b', 'c', 'd'], 'e')).toEqual(['b', 'c', 'd', 'e']);
  });
});
