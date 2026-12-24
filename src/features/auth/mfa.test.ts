import { groupKey, qrSvg } from './mfa';

jest.mock('@/data/supabase', () => ({ supabase: {} }));

it('reads the QR markup from the data URI', () => {
  expect(qrSvg('data:image/svg+xml;utf-8,%3Csvg%3E%3C%2Fsvg%3E')).toBe('<svg></svg>');
  expect(qrSvg('data:image/svg+xml;utf-8,<svg></svg>')).toBe('<svg></svg>');
  expect(qrSvg('data:image/png;base64,AAA')).toBeNull();
});
it('groups the setup key in fours', () => {
  expect(groupKey('JBSWY3DPEHPK3PXPAB')).toBe('JBSW Y3DP EHPK 3PXP AB');
});
