/**
 * Paying a worker through GPay or PhonePe. The app opens the UPI app with the worker's UPI ID
 * and the amount filled in; the person paying checks the name the UPI app shows and enters
 * their PIN there. Nothing here moves money, and the UPI app doesn't tell us the result, so
 * the payment is recorded only after the person says it went through.
 */
export type UpiApp = 'GPay' | 'PhonePe';

/** Deep links that open each app's pay screen (Android and iOS). */
const BASE: Record<UpiApp, { android: string; ios: string }> = {
  GPay: { android: 'tez://upi/pay', ios: 'gpay://upi/pay' },
  PhonePe: { android: 'phonepe://pay', ios: 'phonepe://pay' },
};

/** name@handle, as UPI apps show it (e.g. ravi.k@okaxis, 9876543210@ybl). */
export const isUpiId = (v: string) => /^[a-zA-Z0-9][a-zA-Z0-9.\-_]{1,255}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/.test(v.trim());

/** Last ten digits of an Indian mobile number, or null. */
export function mobileDigits(phone: string | null | undefined): string | null {
  const d = (phone ?? '').replace(/\D/g, '');
  const ten = d.length > 10 ? d.slice(-10) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

/**
 * UPI IDs to try from a phone number. PhonePe gives most people number@ybl, and Paytm number@paytm.
 * Google Pay IDs aren't built from the number, so it has none. The UPI app shows the
 * account holder's name before paying, which is the check that the ID is right.
 */
export function phoneUpiGuesses(phone: string | null | undefined): string[] {
  const m = mobileDigits(phone);
  return m ? [`${m}@ybl`, `${m}@paytm`] : [];
}

/** Payment note, kept short: UPI apps cut it at about 50 characters. */
export const upiNote = (text: string) => text.replace(/[^\w\s.,\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);

export function upiPayUrl(app: UpiApp, o: { upiId: string; name: string; amount: number; note: string }, platform: 'android' | 'ios' | string): string {
  const base = platform === 'ios' ? BASE[app].ios : BASE[app].android;
  const q = [
    ['pa', o.upiId.trim()],
    ['pn', o.name.trim().slice(0, 40)],
    ['am', (Math.round(o.amount * 100) / 100).toFixed(2)],
    ['cu', 'INR'],
    ['tn', upiNote(o.note)],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `${base}?${q}`;
}

/** The note saved with the payment: what was typed, then how it was paid. */
export function payNote(typed: string, o: { app: UpiApp; upiId?: string | null; ref?: string | null }): string {
  const how = [`Paid in ${o.app}`, o.upiId ? `to ${o.upiId.trim()}` : null, o.ref?.trim() ? `UPI ref ${o.ref.trim()}` : null].filter(Boolean).join(' ');
  return [typed.trim(), how].filter(Boolean).join(' · ');
}
