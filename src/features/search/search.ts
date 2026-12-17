import type { Href } from 'expo-router';

export type HitKind = 'site' | 'worker' | 'tool' | 'material' | 'payment' | 'shade';
export type Hit = { kind: HitKind; id: string; title: string; sub: string; href: Href; score: number; swatch?: string };

export const KIND_LABEL: Record<HitKind, string> = {
  site: 'Projects', worker: 'Workers', tool: 'Tools and settings', material: 'Materials', payment: 'Client payments', shade: 'Shades',
};
const ORDER: HitKind[] = ['site', 'worker', 'tool', 'material', 'payment', 'shade'];

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[₹,]/g, '').replace(/\s+/g, ' ').trim();

/**
 * How well `q` matches. Every word of the query has to appear somewhere in `fields`;
 * a field that starts with the query, or words that start with a query word, rank higher.
 * Earlier fields (the title) count more. 0 = no match.
 */
export function matchScore(q: string, fields: (string | number | null | undefined)[]): number {
  const query = norm(q);
  if (!query) return 0;
  const texts = fields.map((f) => norm(String(f ?? '')));
  const all = texts.join(' ');
  const words = query.split(' ');
  if (!words.every((w) => all.includes(w))) return 0;
  let score = 1;
  texts.forEach((t, i) => {
    const weight = i === 0 ? 3 : 1;
    if (t === query) score += 6 * weight;
    else if (t.startsWith(query)) score += 4 * weight;
    for (const w of words) if (new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t)) score += weight;
  });
  return score;
}

export type SearchSources = {
  sites: { id: string; site_name: string; client_name: string; address: string | null; status: string; site_type: string | null }[];
  workers: { id: string; name: string; phone_number: string; role: string; is_active: boolean }[];
  tools: { key: string; label: string; items: string[]; href: Href }[];
  materials: { key: string; name: string; unit: string; brand: string; category: string; qty: number; siteCount: number; onlySiteId: string | null }[];
  payments: { id: string; site_id: string; amount: number; payment_date: string; payment_mode: string; transaction_ref: string | null; notes: string | null }[] | null;
  shades: { id: string; brand: string; code: string; name: string; hex: string }[];
  siteName: (id: string) => string;
};

/** Results grouped by kind, best first in each group, at most `limit` per group. */
export function searchAll(q: string, src: SearchSources, limit = 5): { kind: HitKind; hits: Hit[]; more: number }[] {
  if (norm(q).length < 2) return [];
  const hits: Hit[] = [];
  const add = (h: Omit<Hit, 'score'>, fields: Parameters<typeof matchScore>[1]) => {
    const score = matchScore(q, fields);
    if (score) hits.push({ ...h, score });
  };
  for (const s of src.sites) {
    add({ kind: 'site', id: s.id, title: s.site_name, sub: [s.client_name, s.status, s.address].filter(Boolean).join(' · '),
      href: { pathname: '/sites/[id]', params: { id: s.id } } }, [s.site_name, s.client_name, s.address, s.status, s.site_type]);
  }
  for (const w of src.workers) {
    add({ kind: 'worker', id: w.id, title: w.name, sub: [w.role, w.phone_number, w.is_active ? null : 'Not active'].filter(Boolean).join(' · '),
      href: { pathname: '/more/painters/[id]', params: { id: w.id } } }, [w.name, w.role, w.phone_number, w.phone_number?.replace(/\D/g, '')]);
  }
  for (const t of src.tools) add({ kind: 'tool', id: t.key, title: t.label, sub: t.items.slice(0, 2).join(' · '), href: t.href }, [t.label, ...t.items]);
  for (const m of src.materials) {
    add({ kind: 'material', id: m.key, title: m.name, sub: `${m.qty.toLocaleString('en-IN')} ${m.unit} · ${m.brand} · ${m.siteCount} ${m.siteCount === 1 ? 'site' : 'sites'}`,
      href: m.onlySiteId ? { pathname: '/sites/[id]', params: { id: m.onlySiteId, tab: 'Materials' } } : { pathname: '/more/materials', params: { q: m.name } } },
    [m.name, m.brand, m.category]);
  }
  for (const p of src.payments ?? []) {
    const site = src.siteName(p.site_id);
    add({ kind: 'payment', id: p.id, title: `₹${Number(p.amount).toLocaleString('en-IN')} · ${site}`,
      sub: [p.payment_date.split('-').reverse().join('/'), p.payment_mode, p.transaction_ref && `Ref ${p.transaction_ref}`, p.notes].filter(Boolean).join(' · '),
      href: { pathname: '/sites/[id]', params: { id: p.site_id, tab: 'Billing' } } },
    [String(p.amount), site, p.transaction_ref, p.payment_mode, p.notes]);
  }
  for (const c of src.shades) {
    add({ kind: 'shade', id: c.id, title: `${c.name} · ${c.code}`, sub: c.brand, swatch: c.hex,
      href: { pathname: '/more/shades', params: { q: c.code } } }, [c.code, c.name, c.brand]);
  }
  return ORDER.map((kind) => {
    const k = hits.filter((h) => h.kind === kind).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
    return { kind, hits: k.slice(0, limit), more: Math.max(0, k.length - limit) };
  }).filter((g) => g.hits.length);
}
