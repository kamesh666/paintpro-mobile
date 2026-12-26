import { check, firstBadStep, step1Schema, step2Schema, stepErrors, toSetup } from './signup';

const s1 = { fullName: 'Kamesh Anandhan', phone: '+91 98400 12345', email: 'k@example.com', password: 'secret1', confirm: 'secret1' };
const s2 = { orgType: 'contractor' as const, businessName: 'Sri Maha Painting Service', tradeCode: 'painting', city: 'Chennai, Tamil Nadu', gstin: '', license: '', yard: '', currency: '₹' };

describe('sign-up steps', () => {
  it('step 1 needs a name, email, 6+ character password that matches', () => {
    expect(check(step1Schema, s1).ok).toBe(true);
    const r = check(step1Schema, { ...s1, fullName: ' ', email: 'x', password: '123', confirm: '1234' });
    expect(r.ok ? null : r.errors).toEqual({ fullName: 'Enter your name', email: 'Enter a valid email', password: 'Use at least 6 characters', confirm: 'Passwords don’t match' });
    const m = check(step1Schema, { ...s1, confirm: 'other' });
    expect(m.ok ? null : m.errors).toEqual({ confirm: 'Passwords don’t match' });
    expect(check(step1Schema, { ...s1, phone: '' }).ok).toBe(true);
    expect(check(step1Schema, { ...s1, phone: '123' }).ok).toBe(false);
  });
  it('step 2 needs a business name; GSTIN is optional but checked', () => {
    expect(check(step2Schema, s2).ok).toBe(true);
    const r = check(step2Schema, { ...s2, businessName: '', gstin: '33abc' });
    expect(r.ok ? null : Object.keys(r.errors)).toEqual(['businessName', 'gstin']);
    const g = check(step2Schema, { ...s2, gstin: '33aaaaa0000a1z5' });
    expect(g.ok && g.data.gstin).toBe('33AAAAA0000A1Z5');
  });
  it('each phone screen only reports its own fields', () => {
    const blank = { fullName: '', phone: '', email: '', password: '', confirm: '' };
    const none = { ...s2, businessName: '', gstin: 'x' };
    expect(Object.keys(stepErrors(1, blank, none))).toEqual(['fullName']);
    expect(Object.keys(stepErrors(2, blank, none))).toEqual(['email', 'password']);
    expect(stepErrors(2, { ...s1, confirm: 'other' }, none)).toEqual({ confirm: 'Passwords don’t match' });
    expect(Object.keys(stepErrors(3, blank, none))).toEqual(['businessName']);
    expect(Object.keys(stepErrors(4, blank, none))).toEqual(['gstin']);
    expect(stepErrors(4, s1, s2)).toEqual({});
    expect(firstBadStep(s1, none)).toBe(3);
    expect(firstBadStep(s1, s2)).toBeNull();
  });
  it('builds what the account is created with', () => {
    const a = check(step1Schema, s1); const b = check(step2Schema, s2);
    if (!a.ok || !b.ok) throw new Error('invalid');
    expect(toSetup(a.data, b.data)).toEqual({ fullName: 'Kamesh Anandhan', businessName: 'Sri Maha Painting Service', phone: '+919840012345',
      orgType: 'contractor', tradeCode: 'painting', tradeSpecialization: 'Painting', city: 'Chennai, Tamil Nadu', gstin: '', license: '', yard: '', currency: '₹' });
    const bb = check(step2Schema, { ...s2, orgType: 'builder' });
    if (!bb.ok) throw new Error('invalid');
    expect(toSetup(a.data, bb.data)).toMatchObject({ orgType: 'builder', tradeCode: null, tradeSpecialization: 'Engineer / builder' });
  });
});
