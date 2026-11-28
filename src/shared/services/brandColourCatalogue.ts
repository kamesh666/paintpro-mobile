// Copied from PaintPro-Web src/services/brandColourCatalogue.ts. Only the loader differs (bundled, not fetched).
/**
 * Brand colour catalogue: every published shade from the major Indian paint
 * brands (Asian Paints, Berger, Birla Opus, Nerolac, Nippon, MRF, Dulux).
 *
 * The data (~10.5k colours, ~160 KB gzipped) lives in /public/data/brand-colours.json
 * and is fetched only when the catalogue or quick picker is first opened, so it
 * never weighs down the initial app bundle.
 *
 * Regenerate the JSON with: python3 scripts/build-brand-colours.py <source-folder>
 */

export type CatalogueBrand = 'Asian Paints' | 'Berger' | 'Birla Opus' | 'Nerolac' | 'Nippon' | 'MRF' | 'Dulux';

export interface BrandColour {
  /** Stable id: brand + code (+ hex when a brand reuses a code). */
  id: string;
  brand: CatalogueBrand | string;
  code: string;
  name: string;
  /** Upper-case #RRGGBB */
  hex: string;
  /** The brand's own family label (e.g. "Off Whites"). May be empty. */
  brandFamily: string;
  /** Normalised family shared by all brands; matches the Shade Book family filter. */
  group: string;
  /** Pre-computed lower-case search text. */
  haystack: string;
  /** Same text with spaces and punctuation stripped, so "ow1001" finds "NP OW 1001 P". */
  compact: string;
  lab: [number, number, number];
}

export interface RawCatalogue {
  version: string;
  brands: string[];
  families: string[];
  groups: string[];
  /** [brandIdx, code, name, hexWithoutHash, familyIdx, groupIdx] */
  rows: [number, string, string, string, number, number][];
}


/** Display order and short labels for the brand chips. */
export const CATALOGUE_BRANDS: { brand: CatalogueBrand; short: string }[] = [
  { brand: 'Asian Paints', short: 'AP' },
  { brand: 'Berger', short: 'BP' },
  { brand: 'Birla Opus', short: 'BO' },
  { brand: 'Nerolac', short: 'NR' },
  { brand: 'Nippon', short: 'NP' },
  { brand: 'MRF', short: 'MRF' },
  { brand: 'Dulux', short: 'DL' },
];

// ---------------------------------------------------------------------------
// Colour maths
// ---------------------------------------------------------------------------

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** sRGB (D65) → CIE L*a*b* */
export function hexToLab(hex: string): [number, number, number] {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex).map(lin);
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE76 colour difference. < 2 ≈ indistinguishable, < 5 close, < 10 similar. */
export function deltaE(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

export function describeMatch(dE: number): string {
  if (dE < 2) return 'Near-identical';
  if (dE < 5) return 'Very close';
  if (dE < 10) return 'Close';
  return 'Nearest available';
}

/** Readable text colour (black/white) for a swatch background. */
export function textColourFor(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1F1F1F' : '#FFFFFF';
}

// ---------------------------------------------------------------------------
// Parsing & loading
// ---------------------------------------------------------------------------

const compactText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function parseCatalogue(raw: RawCatalogue): BrandColour[] {
  const seen = new Set<string>();
  return raw.rows.map(([b, code, name, hex6, f, g]) => {
    const brand = raw.brands[b];
    const hex = `#${hex6.toUpperCase()}`;
    let id = `${brand}|${code || name}`;
    if (seen.has(id)) id = `${id}|${hex}`;
    seen.add(id);
    const brandFamily = raw.families[f] ?? '';
    const group = raw.groups[g] ?? '';
    const haystack = `${code} ${name} ${brand} ${brandFamily} ${group} ${hex}`.toLowerCase();
    return {
      id,
      brand,
      code,
      name,
      hex,
      brandFamily,
      group,
      haystack,
      compact: compactText(`${code} ${name}`),
      lab: hexToLab(hex),
    };
  });
}

let cache: BrandColour[] | null = null;

/**
 * Mobile: the catalogue ships inside the app (src/shared/data/brand-colours.json,
 * copied unchanged from the web's public/data), so the shade book works offline.
 * Parsed once, on first use.
 */
export function loadBrandCatalogue(): Promise<BrandColour[]> {
  if (!cache) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cache = parseCatalogue(require('../data/brand-colours.json') as RawCatalogue);
  }
  return Promise.resolve(cache);
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export interface CatalogueQuery {
  query?: string;
  /** Restrict to these brands. Empty / undefined = all brands. */
  brands?: string[];
  /** Normalised family ("group"). 'all' or undefined = any. */
  group?: string;
}

export interface CatalogueResult {
  items: BrandColour[];
  /** True when the query was a hex code and results are sorted by closeness. */
  byHex: boolean;
}

const HEX_QUERY = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

export function parseHexQuery(q: string): string | null {
  const m = q.trim().match(HEX_QUERY);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return `#${h.toUpperCase()}`;
}

function scoreColour(c: BrandColour, q: string, qCompact: string): number {
  const code = c.code.toLowerCase();
  const name = c.name.toLowerCase();
  const codeCompact = compactText(c.code);
  if (code === q || (qCompact && codeCompact === qCompact)) return 0;
  if (name === q) return 1;
  if (code.startsWith(q) || (qCompact && codeCompact.startsWith(qCompact))) return 2;
  if (name.startsWith(q)) return 3;
  if (name.split(/\s+/).some(w => w.startsWith(q))) return 4;
  return 5;
}

/**
 * Filters and ranks the catalogue.
 * - Every word in the query must appear (in code, name, brand, family or hex).
 * - Exact code > exact name > code prefix > name prefix > word prefix > anywhere.
 * - A hex query (#E3E8EA, e3e8ea, #fff) returns every colour sorted by closeness.
 */
export function searchCatalogue(all: BrandColour[], opts: CatalogueQuery): CatalogueResult {
  const brandSet = opts.brands && opts.brands.length > 0 ? new Set(opts.brands) : null;
  const group = opts.group && opts.group !== 'all' ? opts.group : null;
  const q = (opts.query ?? '').trim().toLowerCase();

  const base = all.filter(c => (!brandSet || brandSet.has(c.brand)) && (!group || c.group === group));
  if (!q) return { items: base, byHex: false };

  const hex = parseHexQuery(q);
  if (hex) {
    const target = hexToLab(hex);
    const items = base
      .map(c => ({ c, d: deltaE(target, c.lab) }))
      .sort((a, b) => a.d - b.d)
      .map(x => x.c);
    return { items, byHex: true };
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const qCompact = compactText(q);
  const scored: { c: BrandColour; s: number; i: number }[] = [];
  base.forEach((c, i) => {
    const ok = tokens.every(t => c.haystack.includes(t) || c.compact.includes(compactText(t) || t));
    const wholeCompact = qCompact.length >= 3 && c.compact.includes(qCompact);
    if (ok || wholeCompact) scored.push({ c, s: scoreColour(c, q, qCompact), i });
  });
  scored.sort((a, b) => a.s - b.s || a.i - b.i);
  return { items: scored.map(x => x.c), byHex: false };
}

/** Closest colour in each other brand (for cross-brand matching). */
export function findClosestInOtherBrands(
  colour: Pick<BrandColour, 'hex' | 'brand'> & { lab?: [number, number, number] },
  all: BrandColour[],
  opts: { includeSameBrand?: boolean } = {}
): { colour: BrandColour; deltaE: number }[] {
  const target = colour.lab ?? hexToLab(colour.hex);
  const best = new Map<string, { colour: BrandColour; deltaE: number }>();
  for (const c of all) {
    if (!opts.includeSameBrand && c.brand === colour.brand) continue;
    const d = deltaE(target, c.lab);
    const cur = best.get(c.brand);
    if (!cur || d < cur.deltaE) best.set(c.brand, { colour: c, deltaE: d });
  }
  return [...best.values()].sort((a, b) => a.deltaE - b.deltaE);
}

export function countByBrand(all: BrandColour[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of all) out[c.brand] = (out[c.brand] ?? 0) + 1;
  return out;
}

// ---------------------------------------------------------------------------
// Lookup by brand + code / name (used to show real swatches for saved items)
// ---------------------------------------------------------------------------

/** Maps brand spellings used elsewhere in the app ("Berger Paints", "Nerolac (Kansai)") to catalogue names. */
export function normaliseBrand(brand?: string | null): string {
  const s = (brand ?? '').trim().toLowerCase();
  if (s.startsWith('asian')) return 'Asian Paints';
  if (s.startsWith('berger')) return 'Berger';
  if (s.startsWith('birla opus')) return 'Birla Opus';
  if (s.startsWith('nerolac') || s.includes('kansai')) return 'Nerolac';
  if (s.startsWith('nippon')) return 'Nippon';
  if (s.startsWith('mrf')) return 'MRF';
  if (s.startsWith('dulux') || s.includes('akzo')) return 'Dulux';
  return (brand ?? '').trim();
}

const indexCache = new WeakMap<BrandColour[], { byCode: Map<string, BrandColour>; byName: Map<string, BrandColour> }>();

function getIndex(all: BrandColour[]) {
  let idx = indexCache.get(all);
  if (!idx) {
    idx = { byCode: new Map(), byName: new Map() };
    for (const c of all) {
      const ck = `${c.brand}|${compactText(c.code)}`;
      const nk = `${c.brand}|${c.name.toLowerCase()}`;
      if (!idx.byCode.has(ck)) idx.byCode.set(ck, c);
      if (!idx.byName.has(nk)) idx.byName.set(nk, c);
    }
    indexCache.set(all, idx);
  }
  return idx;
}

/**
 * Finds a catalogue colour for a brand + shade code (preferred) or shade name.
 * Codes are compared without spaces/punctuation, so "NP OW 1001 P" = "npow1001p".
 */
export function findCatalogueColour(
  all: BrandColour[],
  ref: { brand?: string | null; code?: string | null; name?: string | null }
): BrandColour | undefined {
  const brand = normaliseBrand(ref.brand);
  const idx = getIndex(all);
  const code = compactText(ref.code ?? '');
  if (code) {
    const hit = idx.byCode.get(`${brand}|${code}`);
    if (hit) return hit;
  }
  const name = (ref.name ?? '').trim().toLowerCase();
  if (name) return idx.byName.get(`${brand}|${name}`);
  return undefined;
}
