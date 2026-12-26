/** A worker's bank details: same checks as the web (labourBankService.ts), so both accept the same things. */
import { IFSC_RE } from '@/features/business/business';
import { isUpiId } from '@/features/pay/upi';

export type BankForm = { holder: string; account: string; confirm: string; ifsc: string; bank: string; branch: string; upi: string };
type Saved = {
  account_holder: string | null; account_number: string | null; ifsc: string | null;
  bank_name: string | null; branch: string | null; upi_id: string | null;
};
export type BankErrors = Partial<Record<keyof BankForm, string>>;

export const accountDigits = (v: string) => v.replace(/\D/g, '').slice(0, 18);
export const cleanIfsc = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
export const isIfsc = (v: string) => IFSC_RE.test(v);

export const formFrom = (saved: Saved | null | undefined, workerName: string): BankForm => ({
  holder: saved?.account_holder || workerName,
  account: saved?.account_number ?? '',
  confirm: saved?.account_number ?? '',
  ifsc: saved?.ifsc ?? '',
  bank: saved?.bank_name ?? '',
  branch: saved?.branch ?? '',
  upi: saved?.upi_id ?? '',
});

/** Something to pay to: an account number or a UPI ID. */
export const hasBankDetails = (b: Saved | null | undefined): b is Saved => !!b && !!(b.account_number || b.ifsc || b.upi_id);

/** Problems to show, by field. Empty when it can be saved. Either an account or a UPI ID is enough. */
export function bankErrors(f: BankForm): BankErrors {
  const e: BankErrors = {};
  const upi = f.upi.trim();
  if (!f.account && !f.ifsc && !upi) return { account: 'Enter an account number or a UPI ID.' };
  if (f.account || f.ifsc) {
    if (!/^\d{9,18}$/.test(f.account)) e.account = 'Account numbers have 9 to 18 digits.';
    else if (f.account !== f.confirm) e.confirm = 'The two account numbers don’t match.';
    if (!isIfsc(f.ifsc)) e.ifsc = 'IFSC has 11 characters and the 5th is zero, like SBIN0001234.';
    if (!f.holder.trim()) e.holder = 'Enter the name as printed on the passbook.';
  }
  if (upi && !isUpiId(upi)) e.upi = 'A UPI ID looks like name@okaxis.';
  return e;
}

export const toBankRow = (f: BankForm): Saved => ({
  account_holder: f.holder.trim() || null,
  account_number: f.account || null,
  ifsc: f.ifsc || null,
  bank_name: f.bank.trim() || null,
  branch: f.branch.trim() || null,
  upi_id: f.upi.trim() || null,
});

/**
 * Bank and branch for an IFSC, from the same public list the web uses. Only the branch code is
 * sent, never the worker's name or account. Null when unknown or offline: they can be typed in.
 */
export async function lookupIfsc(ifsc: string): Promise<{ bank: string; branch: string } | null> {
  if (!isIfsc(ifsc)) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    const res = await fetch(`https://ifsc.razorpay.com/${ifsc}`, { signal: stop.signal });
    if (!res.ok) return null;
    const d = (await res.json()) as { BANK?: string; BRANCH?: string; CITY?: string };
    return d?.BANK ? { bank: d.BANK, branch: [d.BRANCH, d.CITY].filter(Boolean).join(', ') } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
