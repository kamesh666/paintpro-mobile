import manifest from './rooms.json';

export interface PaintChoice { hex: string; name: string; brand?: string; code?: string }
export interface Surface { id: string; name: string; mask: string; ref: number }
export interface Scheme { name: string; thumb?: string; colours: Record<string, PaintChoice> }
export interface Room {
  id: string; name: string; category: string; width: number; height: number; base: string; thumb: string;
  surfaces: Surface[]; schemes?: Scheme[]; grid: { w: number; h: number; cells: string };
}

export const ROOMS = (manifest as { rooms: Room[] }).rooms;
export type Painted = Record<string, PaintChoice>;

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Which surface is under a tap. x, y are 0–1 across the photo. */
export function surfaceAt(room: Room, x: number, y: number): Surface | null {
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
  const { w, h, cells } = room.grid;
  const v = ALPHABET.indexOf(cells[Math.floor(y * h) * w + Math.floor(x * w)] ?? '0');
  return v > 0 ? room.surfaces[v - 1] ?? null : null;
}

/** The web's paint model (src/lib/visualiser/recolour.ts) as numbers the shader needs. */
export function paintUniform(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

/** Paint list for the summary and a site note: "Back wall — Asian Paints Daybreak (0942)". */
export function paintList(room: Room, painted: Painted): string[] {
  return room.surfaces.filter((s) => painted[s.id]).map((s) => {
    const p = painted[s.id];
    return `${s.name} — ${[p.brand, p.name].filter(Boolean).join(' ')}${p.code ? ` (${p.code})` : ''} ${p.hex}`;
  });
}

/**
 * SkSL port of paintLayerInto(): shade = (lum + lift)^0.7 from the original photo,
 * paint = colour × min(shade / ref, 1.2), blended by the surface mask.
 * Output is premultiplied, so it draws straight over the photo.
 */
export const RECOLOUR_SKSL = `
uniform shader photo;
uniform shader mask;
uniform float3 paint;
uniform float ref;
half4 main(float2 xy) {
  half4 c = photo.eval(xy);
  float a = mask.eval(xy).r;
  if (a <= 0.0) return half4(0);
  float lum = dot(float3(c.rgb), float3(0.299, 0.587, 0.114)) * 255.0;
  float lift = 1.5 * max(0.0, 1.0 - lum / 255.0) * 50.0;
  float shade = pow(min(255.0, lum + lift) / 255.0, 0.7);
  float k = min(shade / max(ref, 0.05), 1.2);
  float3 p = clamp(paint * k, 0.0, 1.0);
  return half4(half3(p * a), half(a));
}`;

export interface UsedColour { surfaces: string[]; hex: string; name: string; brand?: string; code?: string }

/** Colours on the share card: one row per paint, listing every surface it's on, in the room's surface order. */
export function usedColours(room: Room, painted: Painted): UsedColour[] {
  const rows: UsedColour[] = [];
  for (const s of room.surfaces) {
    const p = painted[s.id];
    if (!p) continue;
    const same = rows.find((r) => r.hex.toLowerCase() === p.hex.toLowerCase() && r.name === p.name && r.code === p.code);
    if (same) same.surfaces.push(s.name);
    else rows.push({ surfaces: [s.name], hex: p.hex.toUpperCase(), name: p.name, brand: p.brand, code: p.code });
  }
  return rows;
}
