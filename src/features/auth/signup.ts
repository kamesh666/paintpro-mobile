/** Contractor sign-up, in the web's two steps: you and your login, then your business. */
import { z } from 'zod';

export const TRADES = [
  { code: 'painting', name: 'Painting' }, { code: 'civil', name: 'Civil' }, { code: 'bar_bending', name: 'Bar bending' },
  { code: 'shuttering', name: 'Shuttering' }, { code: 'anti_termite', name: 'Anti-termite' }, { code: 'electrical', name: 'Electrical' },
  { code: 'plumbing', name: 'Plumbing' }, { code: 'waterproofing', name: 'Waterproofing' }, { code: 'tiling', name: 'Tiling' },
  { code: 'carpentry', name: 'Carpentry' }, { code: 'fabrication', name: 'Fabrication' }, { code: 'polishing', name: 'Polishing' },
] as const;
export type TradeCode = (typeof TRADES)[number]['code'];
export const tradeName = (code: string) => TRADES.find((t) => t.code === code)?.name ?? code;

export const CURRENCIES = [
  { value: '₹', label: '₹ INR' }, { value: '$', label: '$ USD' }, { value: 'AED', label: 'AED' }, { value: '£', label: '£ GBP' }, { value: '€', label: '€ EUR' },
] as const;

export type OrgType = 'contractor' | 'builder';

const opt = z.string().trim().max(120);
export const step1Schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name'),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{10,16}$/, 'Enter a 10-digit mobile number').or(z.literal('')),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(6, 'Use at least 6 characters'),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords don’t match' });

export const step2Schema = z.object({
  orgType: z.enum(['contractor', 'builder']),
  businessName: z.string().trim().min(2, 'Enter your business name'),
  tradeCode: z.string(),
  city: opt,
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'GSTIN is 15 characters, like 33AAAAA0000A1Z5').or(z.literal('')),
  license: opt,
  yard: z.string().trim().max(200),
  currency: z.string().min(1),
});

export type Step1 = z.input<typeof step1Schema>;
export type Step2 = z.input<typeof step2Schema>;
export type Errors<T> = Partial<Record<keyof T, string>>;

export function check<T extends z.ZodTypeAny>(schema: T, v: unknown): { ok: true; data: z.output<T> } | { ok: false; errors: Record<string, string> } {
  const r = schema.safeParse(v);
  if (r.success) return { ok: true, data: r.data };
  const errors: Record<string, string> = {};
  for (const i of r.error.issues) errors[String(i.path[0])] ??= i.message;
  return { ok: false, errors };
}

/** The phone asks for the same details over four short screens. */
export type SetupStep = 1 | 2 | 3 | 4;
export type SetupErrors = Errors<Step1 & Step2>;
const STEP_FIELDS: Record<SetupStep, (keyof (Step1 & Step2))[]> = {
  1: ['fullName', 'phone'], 2: ['email', 'password', 'confirm'], 3: ['orgType', 'businessName', 'tradeCode'], 4: ['city', 'gstin', 'license', 'yard', 'currency'],
};

/** What's wrong on this screen only; later screens haven't been filled in yet. */
export function stepErrors(step: SetupStep, a: Step1, b: Step2): SetupErrors {
  const r = step <= 2 ? check(step1Schema, a) : check(step2Schema, b);
  if (r.ok) return {};
  return Object.fromEntries(Object.entries(r.errors).filter(([k]) => (STEP_FIELDS[step] as string[]).includes(k)));
}

export const firstBadStep = (a: Step1, b: Step2): SetupStep | null =>
  ([1, 2, 3, 4] as const).find((s) => Object.keys(stepErrors(s, a, b)).length > 0) ?? null;

/** What the account is created with (profile, organization and its trade), the same fields the web saves. */
export type BusinessSetupFull = {
  fullName: string; businessName: string; phone: string;
  orgType?: OrgType; tradeCode?: string | null; tradeSpecialization?: string; city?: string;
  gstin?: string; license?: string; yard?: string; currency?: string;
};

export function toSetup(a: z.output<typeof step1Schema>, b: z.output<typeof step2Schema>): BusinessSetupFull {
  const builder = b.orgType === 'builder';
  return {
    fullName: a.fullName, businessName: b.businessName, phone: a.phone.replace(/[\s-]/g, ''),
    orgType: b.orgType, tradeCode: builder ? null : b.tradeCode,
    tradeSpecialization: builder ? 'Engineer / builder' : tradeName(b.tradeCode),
    city: b.city, gstin: b.gstin, license: b.license, yard: b.yard, currency: b.currency,
  };
}
