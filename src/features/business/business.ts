/**
 * The service provider's details, printed on every PDF (quotation, invoice, salary slip,
 * bank sheet, reports) and the visualiser card.
 *
 * Where each field lives: all of it on the owner's profile in the database (business name, owner,
 * mobile, address, GSTIN, PAN, tagline, services, licence, logo, email, alternate mobile,
 * website, state, bank, UPI, SAC, quote validity and terms), with organizations for name,
 * mobile and address. A copy of the newer fields stays on the phone: it fills in until the
 * database has them (older app versions kept them only there) and works offline.
 */
import { light } from '@/theme/tokens';

export type Bank = { holder: string; bank: string; account: string; ifsc: string; branch: string };

export type Business = {
  name: string;
  owner: string;
  phone: string;
  altPhone: string;
  email: string;
  website: string;
  address: string;
  state: string;
  gstin: string;
  pan: string;
  license: string;
  tagline: string;
  services: string;
  logoUrl: string;
  bank: Bank;
  upi: string;
  /** GST service code for painting work. */
  sac: string;
  validityDays: number;
  /** One term per line. */
  terms: string;
};

/** The part the app used to keep only on the phone (now also in the database). */
export type BusinessExtras = Pick<Business, 'email' | 'altPhone' | 'website' | 'state' | 'bank' | 'upi' | 'sac' | 'validityDays' | 'terms'>;

export const DEFAULT_TERMS = [
  'Rates include labour and materials as described above, unless stated otherwise.',
  'Advance of 40% on confirmation, 40% during work and the balance on completion.',
  'Area is measured on site; the final bill follows the actual measured area.',
  'Any extra work beyond this quotation is charged separately at agreed rates.',
  'Surface repairs such as cracks, dampness or seepage are not included unless listed.',
  'GST is charged as applicable at the time of billing.',
].join('\n');

export const DEFAULT_EXTRAS: BusinessExtras = {
  email: '', altPhone: '', website: '', state: '',
  bank: { holder: '', bank: '', account: '', ifsc: '', branch: '' }, upi: '',
  sac: '995473', validityDays: 30, terms: DEFAULT_TERMS,
};

type ProfileLike = {
  business_name?: string | null; full_name?: string | null; phone_number?: string | null; address?: string | null;
  gstin?: string | null; gst_number?: string | null; pan_number?: string | null; contractor_license?: string | null;
  tagline?: string | null; trade_specialization?: string | null; logo_url?: string | null;
  business_email?: string | null; alt_phone_number?: string | null; website?: string | null; state?: string | null;
  bank_account_holder?: string | null; bank_name?: string | null; bank_branch?: string | null; bank_account_number?: string | null;
  bank_ifsc?: string | null; upi_id?: string | null; sac_code?: string | null; quote_validity_days?: number | null; quote_terms?: string | null;
} | null | undefined;
type OrgLike = { name?: string | null; phone_number?: string | null; address?: string | null } | null | undefined;

const t = (...v: (string | null | undefined)[]) => (v.find((x) => x && x.trim()) ?? '').trim();

/** Database fields first, then the phone's copy, then defaults. The login email fills in a missing business email. */
export function mergeBusiness(profile: ProfileLike, org: OrgLike, extras: Partial<BusinessExtras>, loginEmail: string, fallbackName: string): Business {
  const p = profile ?? {};
  const xb: Partial<Bank> = extras.bank ?? {};
  const x: BusinessExtras = {
    email: t(p.business_email, extras.email),
    altPhone: t(p.alt_phone_number, extras.altPhone),
    website: t(p.website, extras.website),
    state: t(p.state, extras.state),
    bank: {
      holder: t(p.bank_account_holder, xb.holder), bank: t(p.bank_name, xb.bank), branch: t(p.bank_branch, xb.branch),
      account: t(p.bank_account_number, xb.account), ifsc: t(p.bank_ifsc, xb.ifsc).toUpperCase(),
    },
    upi: t(p.upi_id, extras.upi),
    sac: t(p.sac_code, extras.sac, DEFAULT_EXTRAS.sac),
    validityDays: p.quote_validity_days ?? extras.validityDays ?? DEFAULT_EXTRAS.validityDays,
    terms: t(p.quote_terms, extras.terms, DEFAULT_EXTRAS.terms),
  };
  return {
    name: t(profile?.business_name, org?.name, fallbackName),
    owner: t(profile?.full_name),
    phone: t(profile?.phone_number, org?.phone_number),
    address: t(profile?.address, org?.address),
    gstin: t(profile?.gstin, profile?.gst_number).toUpperCase(),
    pan: t(profile?.pan_number).toUpperCase(),
    license: t(profile?.contractor_license),
    tagline: t(profile?.tagline),
    services: t(profile?.trade_specialization),
    logoUrl: t(profile?.logo_url),
    ...x,
    email: t(x.email, loginEmail),
  };
}

/** What's missing that clients and GST rules expect on a quotation. */
export function missingDetails(b: Business): string[] {
  const out: string[] = [];
  if (!b.phone) out.push('mobile');
  if (!b.email) out.push('email');
  if (!b.address) out.push('address');
  if (!b.gstin) out.push('GSTIN');
  if (!b.bank.account && !b.upi) out.push('bank or UPI');
  return out;
}

/** GSTIN: 2-digit state code, PAN, entity number, Z, check character. */
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

// --- HTML shared by every PDF ---
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Page styles every PDF starts from, so they look like one set. */
export const pdfBaseCss = `
  @page { margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; color: ${light.ink}; font-size: 11pt; margin: 0; }
  .bh { display: flex; justify-content: space-between; gap: 16px; padding-bottom: 10px; border-bottom: 3px solid ${light.acc}; }
  .bh-l { display: flex; gap: 12px; align-items: flex-start; min-width: 0; }
  .logo { width: 58px; height: 58px; border-radius: 12px; object-fit: cover; }
  .mono { width: 58px; height: 58px; border-radius: 12px; background: ${light.acc}; color: #fff; font: 700 26pt Arial; display: flex; align-items: center; justify-content: center; }
  .bn { font-size: 18pt; font-weight: 700; margin: 0; line-height: 1.15; }
  .tag { color: ${light.ink2}; font-size: 10pt; margin-top: 2px; }
  .ct { color: ${light.ink3}; font-size: 9.5pt; margin-top: 4px; line-height: 1.45; }
  .ct b { color: ${light.ink2}; font-weight: 600; }
  .doc { text-align: right; white-space: nowrap; }
  .doc h1 { font-size: 16pt; letter-spacing: 1px; margin: 0; color: ${light.acc}; text-transform: uppercase; }
  .doc .m { color: ${light.ink3}; font-size: 9.5pt; margin-top: 4px; line-height: 1.5; }
  .doc .m b { color: ${light.ink}; }
  .sub { color: ${light.ink3}; font-size: 9.5pt; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .6px; color: ${light.ink3}; margin: 16px 0 6px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 6px 5px; border-bottom: 1px solid ${light.line}; text-align: left; vertical-align: top; }
  th { font-size: 9pt; color: ${light.ink3}; font-weight: 600; background: ${light.wash}; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tot td { font-weight: 700; font-size: 12.5pt; border-top: 2px solid ${light.ink}; border-bottom: 0; }
  .bf { margin-top: 22px; padding-top: 8px; border-top: 1px solid ${light.line}; color: ${light.ink3}; font-size: 8.5pt; text-align: center; }
`;

/** Business header: logo, name, tagline, contact, GSTIN/PAN on the left; document title and numbers on the right. */
export function businessHeaderHtml(b: Pick<Business, 'name' | 'tagline' | 'services' | 'address' | 'state' | 'phone' | 'altPhone' | 'email' | 'website' | 'gstin' | 'pan' | 'logoUrl'> & Partial<Pick<Business, 'license'>>,
  doc: { title: string; lines: [string, string][] }) {
  const logo = /^https?:\/\//.test(b.logoUrl) ? `<img class="logo" src="${esc(b.logoUrl)}">` : `<div class="mono">${esc((b.name || 'P').charAt(0).toUpperCase())}</div>`;
  const contact = [b.phone && `<b>Mobile</b> ${esc([b.phone, b.altPhone].filter(Boolean).join(', '))}`, b.email && `<b>Email</b> ${esc(b.email)}`, b.website && esc(b.website)].filter(Boolean).join(' &nbsp;·&nbsp; ');
  const tax = [b.gstin && `<b>GSTIN</b> ${esc(b.gstin)}`, b.pan && `<b>PAN</b> ${esc(b.pan)}`, b.license && `<b>Licence</b> ${esc(b.license)}`].filter(Boolean).join(' &nbsp;·&nbsp; ');
  const address = [b.address, b.state].filter(Boolean).map(esc).join(', ');
  return `<div class="bh"><div class="bh-l">${logo}<div style="min-width:0">
    <div class="bn">${esc(b.name)}</div>
    ${[b.tagline, b.services].filter(Boolean).length ? `<div class="tag">${[b.tagline, b.services].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
    <div class="ct">${address ? `${address}<br>` : ''}${contact}${tax ? `<br>${tax}` : ''}</div>
  </div></div>
  <div class="doc"><h1>${esc(doc.title)}</h1><div class="m">${doc.lines.map(([k, v]) => `${esc(k)} <b>${esc(v)}</b>`).join('<br>')}</div></div></div>`;
}

export const businessFooterHtml = (b: Pick<Business, 'name' | 'phone' | 'email'>) =>
  `<div class="bf">${esc(b.name)}${b.phone ? ` · ${esc(b.phone)}` : ''}${b.email ? ` · ${esc(b.email)}` : ''}</div>`;

/** Bank and UPI block for quotations and invoices; empty when neither is set. */
export function paymentDetailsHtml(b: Pick<Business, 'bank' | 'upi'>) {
  const k = b.bank;
  const rows = [
    k.holder && ['Account name', k.holder], k.bank && ['Bank', `${k.bank}${k.branch ? `, ${k.branch}` : ''}`],
    k.account && ['Account no.', k.account], k.ifsc && ['IFSC', k.ifsc], b.upi && ['UPI', b.upi],
  ].filter(Boolean) as [string, string][];
  if (!rows.length) return '';
  return `<h2>Payment details</h2><table class="kv">${rows.map(([a, v]) => `<tr><td style="width:32%" class="sub">${esc(a)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const three = (n: number) => [Math.floor(n / 100) ? `${ONES[Math.floor(n / 100)]} Hundred` : '', n % 100 ? two(n % 100) : ''].filter(Boolean).join(' ');

/** Indian numbering in words: 2,27,140 → "Rupees Two Lakh Twenty Seven Thousand One Hundred Forty Only". */
export function amountInWords(amount: number): string {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(`${crore < 1000 ? three(crore) : amountInWords(crore).replace(/^Rupees | Only$/g, '')} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (n) parts.push(three(n));
  return `Rupees ${parts.join(' ')} Only`;
}

/** PDF helpers accept full details or just a name (older callers and tests). */
export type BusinessInput = string | (Partial<Business> & { name: string });
export function asBusiness(x: BusinessInput): Business {
  const base = mergeBusiness(null, null, {}, '', typeof x === 'string' ? x : x.name);
  return typeof x === 'string' ? base : { ...base, ...x, bank: { ...base.bank, ...(x.bank ?? {}) } };
}

/** The profile columns for the fields the app used to keep only on the phone. */
export function extrasColumns(b: BusinessExtras) {
  const nul = (s: string) => s.trim() || null;
  return {
    business_email: nul(b.email), alt_phone_number: nul(b.altPhone), website: nul(b.website), state: nul(b.state),
    bank_account_holder: nul(b.bank.holder), bank_name: nul(b.bank.bank), bank_branch: nul(b.bank.branch),
    bank_account_number: nul(b.bank.account), bank_ifsc: nul(b.bank.ifsc.toUpperCase()), upi_id: nul(b.upi),
    sac_code: nul(b.sac), quote_validity_days: b.validityDays, quote_terms: nul(b.terms),
  };
}

/** True when the database has the columns (the profile row comes back with them). */
export const hasExtrasColumns = (profile: object | null | undefined) => !!profile && 'quote_terms' in profile;

/** Phone-only values the database is still missing: what to copy up once. */
export function extrasToUpload(profile: ProfileLike, phone: Partial<BusinessExtras>): Partial<ReturnType<typeof extrasColumns>> | null {
  if (!profile) return null;
  const full = extrasColumns({ ...DEFAULT_EXTRAS, ...phone, bank: { ...DEFAULT_EXTRAS.bank, ...(phone.bank ?? {}) } });
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(full)) {
    const have = (profile as Record<string, unknown>)[k];
    const empty = have == null || have === '';
    // Defaults aren't worth copying; the app supplies them anyway.
    const isDefault = (k === 'sac_code' && v === DEFAULT_EXTRAS.sac) || (k === 'quote_validity_days' && v === DEFAULT_EXTRAS.validityDays) || (k === 'quote_terms' && v === DEFAULT_EXTRAS.terms);
    if (empty && v != null && v !== '' && !isDefault) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}
