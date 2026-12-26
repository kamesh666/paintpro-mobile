import { generatePassword, hasLogin, loginMessage, memberState, passwordError, siteSummary, supervisorErrors, whatsappTo } from './logic';

const id = '3f2b8c1e-1111-4222-8333-444455556666';
const sites = ['A', 'B', 'C', 'D'].map((n) => ({ id: n, site_name: `Site ${n}` }));

it('knows who has a login', () => {
  expect(hasLogin({ user_id: id })).toBe(true);
  expect(hasLogin({ user_id: 'usr-sup-1' })).toBe(false);
  expect(memberState({ user_id: id, is_active: true }).label).toBe('Active');
  expect(memberState({ user_id: id, is_active: false }).label).toBe('Login off');
  expect(memberState({ user_id: 'usr-sup-1', is_active: true }).label).toBe('No login yet');
});

it('makes readable passwords with upper, lower and digits', () => {
  let n = 7;
  const bytes = () => { n = (n * 73 + 41) % 65536; return Uint8Array.of(n >> 8); };
  const made = Array.from({ length: 200 }, () => generatePassword(bytes));
  for (const p of made) {
    expect(p).toHaveLength(10);
    expect(p).toMatch(/[A-Z]/); expect(p).toMatch(/[a-z]/); expect(p).toMatch(/[2-9]/);
    expect(p).not.toMatch(/[0O1lIi]/);
  }
  expect(new Set(made).size).toBeGreaterThan(190);
});

it('sums up the sites', () => {
  expect(siteSummary([], sites)).toBe('All sites');
  expect(siteSummary(['A', 'C'], sites)).toBe('Site A, Site C');
  expect(siteSummary(['A', 'B', 'C', 'D'], sites)).toBe('Site A, Site B, Site C +1 more');
  expect(siteSummary(['gone'], sites)).toBe('No sites');
});

it('writes the message and opens the right chat', () => {
  const text = loginMessage({ name: 'Ravi', email: 'r@example.com', password: 'Ab2&x#cdef', phone: '', sites: 'All sites' }, 'Demo Painting');
  expect(text).toContain('Email: r@example.com\nPassword: Ab2&x#cdef\nSites: All sites');
  expect(whatsappTo('98400 12345', 'a&b')).toBe('https://wa.me/919840012345?text=a%26b');
  expect(whatsappTo('09840012345', 'a')).toBe('https://wa.me/919840012345?text=a');
  expect(whatsappTo('+971 50 123 4567', 'a')).toBe('https://wa.me/971501234567?text=a');
  expect(whatsappTo('', 'a')).toBe('https://wa.me/?text=a');
});

it('checks the form', () => {
  const ok = { name: 'Ravi', email: 'r@example.com', phone: '', password: '12345678', all: true, ids: [] };
  expect(supervisorErrors(ok)).toEqual({});
  expect(Object.keys(supervisorErrors({ ...ok, name: ' ', email: 'x', password: '123', all: false }))).toEqual(['name', 'email', 'password', 'sites']);
  expect(supervisorErrors({ ...ok, email: '', password: '' }, true)).toEqual({});
  expect(passwordError('x'.repeat(73))).toBeTruthy();
});
