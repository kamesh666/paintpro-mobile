/** Exact site location: read it from a pasted Maps link or GPS, and build the links painters open. */

export type LatLng = { lat: number; lng: number };

const valid = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const make = (lat: string | number, lng: string | number): LatLng | null => {
  const a = Number(lat); const b = Number(lng);
  return valid(a, b) ? { lat: round6(a), lng: round6(b) } : null;
};

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
/**
 * The point in a Google Maps link, a geo: link or plain "12.97, 77.59". Prefers the place pin
 * (!3d…!4d…) over the map centre (@…), since the centre can be off from the marker.
 */
export function parseLocation(text: string | null | undefined): LatLng | null {
  if (!text) return null;
  let t = text.trim();
  try { t = decodeURIComponent(t); } catch { /* keep as is */ }
  const tries: RegExp[] = [
    new RegExp(`!3d${NUM}!4d${NUM}`),
    new RegExp(`[?&](?:q|query|ll|daddr|destination|center|sll)=(?:loc:)?${NUM}\\s*,\\s*${NUM}`),
    new RegExp(`geo:${NUM},${NUM}`),
    new RegExp(`/search/${NUM},\\+?\\s*${NUM}`),
    new RegExp(`/place/${NUM},\\+?\\s*${NUM}`),
    new RegExp(`@${NUM},${NUM}`),
    new RegExp(`^${NUM}\\s*,\\s*${NUM}$`),
  ];
  for (const re of tries) {
    const m = t.match(re);
    if (m) { const p = make(m[1], m[2]); if (p) return p; }
  }
  return null;
}

/** maps.app.goo.gl / goo.gl/maps links hide the point until they are opened. */
export const isShortMapsLink = (text: string) => /^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\//i.test(text.trim());

/** Open a short Maps link (follows the redirect) and read the point from where it lands. */
export async function resolveShortLink(url: string, fetcher: typeof fetch = fetch): Promise<LatLng | null> {
  const href = /^https?:/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  const res = await fetcher(href, { redirect: 'follow' });
  const fromUrl = parseLocation(res.url);
  if (fromUrl) return fromUrl;
  const body = await res.text();
  return parseLocation(body.match(/!3d-?\d+\.\d+!4d-?\d+\.\d+/)?.[0] ?? '') ??
    parseLocation(body.match(/https:\/\/www\.google\.[a-z.]+\/maps[^"'\s<>]+/)?.[0] ?? '');
}

export const fmtCoords = (p: LatLng) => `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`;
export const mapsLink = (p: LatLng) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
/** A route from where attendance was marked to the site, so both show on one map. */
export const routeLink = (from: LatLng, to: LatLng) => `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;
export const directionsLink = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;

export function siteLatLng(site: { latitude?: number | null; longitude?: number | null }): LatLng | null {
  return site.latitude != null && site.longitude != null ? make(site.latitude, site.longitude) : null;
}

/** The WhatsApp message for painters: site, client, address, the pin, and any access notes. */
export function shareMessage(site: { site_name: string; client_name: string; address?: string | null }, p: LatLng, extra?: string | null): string {
  return [
    `Site: ${site.site_name}`,
    `Client: ${site.client_name}`,
    site.address ? `Address: ${site.address}` : null,
    `Location: ${mapsLink(p)}`,
    extra?.trim() ? extra.trim() : null,
  ].filter(Boolean).join('\n');
}

export const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Straight-line distance in metres. */
export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6371000; const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const fmtDistance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
