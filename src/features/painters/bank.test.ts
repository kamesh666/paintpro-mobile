import { accountDigits, bankErrors, cleanIfsc, formFrom, hasBankDetails, lookupIfsc, toBankRow } from './bank';

const empty = formFrom(null, 'Ravi');
const good = { ...empty, account: '123456789012', confirm: '123456789012', ifsc: 'SBIN0001234' };

describe('worker bank details', () => {
  it('starts from the worker’s name, or from what is saved', () => {
    expect(empty).toMatchObject({ holder: 'Ravi', account: '', upi: '' });
    const f = formFrom({ account_holder: 'R Kumar', account_number: '123456789', ifsc: 'SBIN0001234', bank_name: null, branch: null, upi_id: null }, 'Ravi');
    expect(f).toMatchObject({ holder: 'R Kumar', account: '123456789', confirm: '123456789', bank: '' });
  });

  it('cleans what is typed', () => {
    expect(accountDigits('1234 5678-9012')).toBe('123456789012');
    expect(cleanIfsc('sbin 0001234x')).toBe('SBIN0001234');
  });

  it('accepts an account, or only a UPI ID', () => {
    expect(bankErrors(good)).toEqual({});
    expect(bankErrors({ ...empty, upi: 'ravi@okaxis' })).toEqual({});
  });

  it('explains each problem', () => {
    expect(bankErrors(empty)).toHaveProperty('account');
    expect(bankErrors({ ...good, confirm: '123456789013' })).toEqual({ confirm: expect.any(String) });
    expect(bankErrors({ ...good, account: '1234', confirm: '1234' })).toHaveProperty('account');
    expect(bankErrors({ ...good, ifsc: 'SBIN1001234' })).toHaveProperty('ifsc');
    expect(bankErrors({ ...good, ifsc: '' })).toHaveProperty('ifsc');
    expect(bankErrors({ ...empty, ifsc: 'SBIN0001234' })).toHaveProperty('account');
    expect(bankErrors({ ...good, holder: ' ' })).toHaveProperty('holder');
    expect(bankErrors({ ...good, upi: 'ravi' })).toEqual({ upi: expect.any(String) });
  });

  it('saves blanks as null, and a row with neither account nor UPI counts as no details', () => {
    const row = toBankRow({ ...empty, upi: ' ravi@okaxis ' });
    expect(row).toMatchObject({ account_number: null, ifsc: null, upi_id: 'ravi@okaxis' });
    expect(hasBankDetails(row)).toBe(true);
    expect(hasBankDetails(toBankRow(empty))).toBe(false);
  });

  it('looks up only a full IFSC, and gives null when offline', async () => {
    const f = jest.fn().mockRejectedValue(new Error('offline'));
    globalThis.fetch = f;
    expect(await lookupIfsc('SBIN')).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(await lookupIfsc('SBIN0001234')).toBeNull();
    f.mockResolvedValue({ ok: true, json: async () => ({ BANK: 'State Bank of India', BRANCH: 'MAIN', CITY: 'CHENNAI' }) });
    expect(await lookupIfsc('SBIN0001234')).toEqual({ bank: 'State Bank of India', branch: 'MAIN, CHENNAI' });
  });
});
