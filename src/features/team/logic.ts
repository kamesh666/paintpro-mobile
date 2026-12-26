/** Supervisor logins, the same rules and wording as the web (teamService, InviteSupervisorModal). */
import type { MemberRow } from '@/auth/workspace';

export const MIN_SUPERVISOR_PASSWORD = 8;
/** The web app, for the message a supervisor gets. */
export const WEB_LOGIN = 'https://paint-pro-web.vercel.app';

/** Older invites have a placeholder id instead of a real login. */
export const hasLogin = (m: Pick<MemberRow, 'user_id'>) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(m.user_id ?? '');

export function memberState(m: Pick<MemberRow, 'user_id' | 'is_active'>): { label: string; tone: 'ok' | 'warn' | 'mute' } {
  if (!hasLogin(m)) return { label: 'No login yet', tone: 'warn' };
  return m.is_active ? { label: 'Active', tone: 'ok' } : { label: 'Login off', tone: 'mute' };
}

/** Easy to read out: no 0/O or 1/l/I, always upper, lower and digits. `bytes` must be a secure random source. */
export function generatePassword(bytes: (n: number) => Uint8Array, length = 10): string {
  const upper = 'ABCDEFGHJKMNPQRSTUVWXYZ', lower = 'abcdefghjkmnpqrstuvwxyz', digits = '23456789';
  const all = upper + lower + digits;
  const rand = (n: number) => {
    const limit = Math.floor(256 / n) * n; // skip the uneven tail so every character is equally likely
    for (;;) { const b = bytes(1)[0]; if (b < limit) return b % n; }
  };
  const chars = [upper, lower, digits].map((s) => s[rand(s.length)]);
  while (chars.length < Math.max(length, MIN_SUPERVISOR_PASSWORD)) chars.push(all[rand(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = rand(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

export function siteSummary(ids: string[] | null | undefined, sites: { id: string; site_name: string }[]): string {
  if (!ids?.length) return 'All sites';
  const names = sites.filter((s) => ids.includes(s.id)).map((s) => s.site_name);
  if (!names.length) return 'No sites';
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3} more`;
}

export type Login = { name: string; email: string; password: string; phone: string; sites: string };

export const loginMessage = (l: Login, business: string) =>
  `Hello ${l.name},\n\nYou have been added as a Site Supervisor for ${business || 'our team'} on PaintPro.\n\n`
  + `Sign in on the PaintPro app or at ${WEB_LOGIN}\nEmail: ${l.email}\nPassword: ${l.password}\nSites: ${l.sites}\n\nPlease keep this password private.`;

/** Opens the chat with them, or WhatsApp's contact list when there is no number. */
export function whatsappTo(phone: string, text: string) {
  const d = phone.replace(/\D/g, '').replace(/^0+/, '');
  return `https://wa.me/${d.length === 10 ? `91${d}` : d.length > 10 ? d : ''}?text=${encodeURIComponent(text)}`;
}

export type SupervisorForm = { name: string; email: string; phone: string; password: string; all: boolean; ids: string[] };
export type SupervisorErrors = Partial<Record<'name' | 'email' | 'password' | 'sites', string>>;

/** `editing`: the email and password aren't changed there. */
export function supervisorErrors(f: SupervisorForm, editing = false): SupervisorErrors {
  const e: SupervisorErrors = {};
  if (!f.name.trim()) e.name = 'Enter their name';
  if (!editing && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email';
  if (!editing) { const p = passwordError(f.password); if (p) e.password = p; }
  if (!f.all && !f.ids.length) e.sites = 'Choose at least one site, or turn on All sites';
  return e;
}

export const passwordError = (p: string) =>
  p.length < MIN_SUPERVISOR_PASSWORD ? `Use at least ${MIN_SUPERVISOR_PASSWORD} characters` : p.length > 72 ? 'Use at most 72 characters' : undefined;
