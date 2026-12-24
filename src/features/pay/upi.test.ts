import { isUpiId, mobileDigits, payNote, phoneUpiGuesses, upiNote, upiPayUrl } from './upi';

describe('UPI pay', () => {
  it('checks UPI IDs', () => {
    expect(isUpiId('ravi.k@okaxis')).toBe(true);
    expect(isUpiId(' 9876543210@ybl ')).toBe(true);
    expect(isUpiId('9876543210')).toBe(false);
    expect(isUpiId('ravi@')).toBe(false);
    expect(isUpiId('@ybl')).toBe(false);
  });

  it('reads Indian mobile numbers', () => {
    expect(mobileDigits('+91 98765 43210')).toBe('9876543210');
    expect(mobileDigits('09876543210')).toBe('9876543210');
    expect(mobileDigits('12345')).toBeNull();
    expect(mobileDigits(null)).toBeNull();
  });

  it('suggests phone-number UPI IDs', () => {
    expect(phoneUpiGuesses('98765 43210')).toEqual(['9876543210@ybl', '9876543210@paytm']);
    expect(phoneUpiGuesses('')).toEqual([]);
  });

  it('builds each app’s pay link with the amount filled in', () => {
    const o = { upiId: 'ravi@ybl', name: 'Ravi Kumar', amount: 2450.5, note: 'Wages 16–22 Dec' };
    expect(upiPayUrl('PhonePe', o, 'android')).toBe('phonepe://pay?pa=ravi%40ybl&pn=Ravi%20Kumar&am=2450.50&cu=INR&tn=Wages%2016%2022%20Dec');
    expect(upiPayUrl('GPay', o, 'android').startsWith('tez://upi/pay?pa=ravi%40ybl')).toBe(true);
    expect(upiPayUrl('GPay', o, 'ios').startsWith('gpay://upi/pay?')).toBe(true);
  });

  it('keeps the payment note short and plain', () => {
    expect(upiNote('Wages <b>week</b> & more')).toBe('Wages b week b more');
    expect(upiNote('x'.repeat(80))).toHaveLength(50);
  });

  it('saves how it was paid with the note', () => {
    expect(payNote('Week 51', { app: 'GPay', upiId: 'ravi@okaxis', ref: ' 4321 ' })).toBe('Week 51 · Paid in GPay to ravi@okaxis UPI ref 4321');
    expect(payNote('', { app: 'PhonePe' })).toBe('Paid in PhonePe');
  });
});
