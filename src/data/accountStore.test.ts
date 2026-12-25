import { accountStore, setStorageAccount } from './accountStore';

const mockDisk = new Map<string, string>();
jest.mock('@/data/kvStore', () => ({ __esModule: true, default: {
  getItemSync: (k: string) => mockDisk.get(k) ?? null,
  setItemSync: (k: string, v: string) => { mockDisk.set(k, v); },
  setItem: async (k: string, v: string) => { mockDisk.set(k, v); },
  removeItemSync: (k: string) => mockDisk.delete(k),
} }));

const KEY = 'paintpro.businessExtras.v1';
const make = () => accountStore<{ upi: string }>(KEY, (saved) => ({ upi: '', ...saved }));

beforeEach(() => { mockDisk.clear(); setStorageAccount(null); });

describe('accountStore', () => {
  it('the next account never sees the last one’s details, and the owner gets them back', () => {
    const s = make();
    setStorageAccount('a');
    s.write({ upi: 'a@upi' });
    setStorageAccount(null);
    expect(s.read().upi).toBe('');
    setStorageAccount('b');
    expect(s.read().upi).toBe('');
    s.write({ upi: 'b@upi' });
    setStorageAccount('a');
    expect(s.read().upi).toBe('a@upi');
  });

  it('gives details saved by an older version to the account that was signed in', () => {
    mockDisk.set(KEY, '{"upi":"old@upi"}');
    setStorageAccount('a', true);
    expect(make().read().upi).toBe('old@upi');
    expect(mockDisk.has(KEY)).toBe(false);
    setStorageAccount('b', true);
    expect(make().read().upi).toBe('');
  });

  it('leaves them unread when someone signs in fresh', () => {
    mockDisk.set(KEY, '{"upi":"old@upi"}');
    setStorageAccount('b');
    expect(make().read().upi).toBe('');
    expect(mockDisk.has(KEY)).toBe(true);
  });

  it('starts fresh when the saved value is unreadable', () => {
    mockDisk.set(`${KEY}.a`, '{nope');
    setStorageAccount('a');
    expect(make().read().upi).toBe('');
  });
});
