/**
 * Colour ideas, worked out on the phone: no AI service, no internet, and the photo never leaves it.
 * These are rules, not a trained model. It sees colours and brightness, not objects: it can tell
 * there is brown low in the photo, not that it is a sofa.
 *
 *   photo pixels → readLook() → light + colours that will stay → suggestSchemes() → ranked schemes
 *
 * Schemes are target colours; matchScheme() in colourIdeas.ts turns them into real brand shades.
 * Colours are handled as LCh (lightness 0–100, chroma = strength, hue in degrees) because equal
 * steps there look about equal to the eye.
 */
import { deltaE, hexToLab } from '@shared/services/brandColourCatalogue';

type Lab = [number, number, number];
interface Lch { l: number; c: number; h: number }

export const ROOMS = ['Living Room', 'Bedroom', 'Kids Room', 'Kitchen', 'Hall', 'Office', 'Exterior', 'Compound Wall'] as const;
export const MOODS = ['Any', 'Light and airy', 'Warm', 'Calm', 'Bold', 'Traditional'] as const;
export const LIKES = ['Any', 'Blue', 'Green', 'Yellow', 'Orange', 'Red or pink', 'Purple', 'Neutral'] as const;
export const LIGHTS = ['From photo', 'Bright', 'Dark'] as const;
export type RoomType = (typeof ROOMS)[number];
export type Mood = (typeof MOODS)[number];
export type Like = (typeof LIKES)[number];
export type Light = 'bright' | 'medium' | 'dark';

export interface Tone { hex: string; share: number }
/** What the engine reads from a photo. `keep` = colours low in the photo that aren't the walls. */
export interface PhotoLook { light: Light; keep: Tone[] }

export interface SchemeColours { main: string; accent: string; ceiling?: string; trim: string }
export interface Scheme { name: string; reason: string; colours: SchemeColours }

export const isOutside = (room: string) => room === 'Exterior' || room === 'Compound Wall';

// --- Colour maths -----------------------------------------------------------

const toHex = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0').toUpperCase();
const wrap = (h: number) => ((h % 360) + 360) % 360;
const hueGap = (a: number, b: number) => { const d = Math.abs(wrap(a) - wrap(b)); return d > 180 ? 360 - d : d; };
const lchToLab = ({ l, c, h }: Lch): Lab => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
const labToLch = ([l, a, b]: Lab): Lch => ({ l, c: Math.hypot(a, b), h: wrap((Math.atan2(b, a) * 180) / Math.PI) });

/** The reverse of the catalogue's hexToLab. Colours a screen can't show are clamped. */
export function labToHex([l, a, b]: Lab): string {
  const fy = (l + 16) / 116;
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const x = inv(fy + a / 500) * 0.95047, y = inv(fy), z = inv(fy - b / 200) * 1.08883;
  const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
  return `#${toHex(gamma(3.2406 * x - 1.5372 * y - 0.4986 * z))}${toHex(gamma(-0.9689 * x + 1.8758 * y + 0.0415 * z))}${toHex(gamma(0.0557 * x - 0.204 * y + 1.057 * z))}`;
}

// --- Reading the photo ------------------------------------------------------

/** Main colours of a set of pixels, biggest first (k-means; same photo in, same answer out). */
function mainTones(px: Lab[], k = 6): { lab: Lab; share: number }[] {
  if (!px.length) return [];
  // Start from colours far apart, so a small strong colour gets its own group.
  const centres: Lab[] = [px[Math.floor(px.length / 2)]];
  while (centres.length < k) {
    let far = px[0], best = -1;
    for (const p of px) {
      const d = Math.min(...centres.map((c) => deltaE(p, c)));
      if (d > best) { best = d; far = p; }
    }
    if (best < 4) break;
    centres.push(far);
  }
  let counts: number[] = [];
  for (let round = 0; round < 8; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let at = 0, best = Infinity;
      for (let i = 0; i < centres.length; i++) { const d = deltaE(p, centres[i]); if (d < best) { best = d; at = i; } }
      const s = sums[at]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    sums.forEach((s, i) => { if (s[3]) centres[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    counts = sums.map((s) => s[3]);
  }
  return centres.map((lab, i) => ({ lab, share: counts[i] / px.length })).filter((t) => t.share > 0).sort((a, b) => b.share - a.share);
}

/** Reads a small RGBA photo (about 96 px wide is plenty). */
export function readLook(rgba: ArrayLike<number>, width: number, height: number): PhotoLook {
  if (!(width > 0 && height > 0) || rgba.length < width * height * 4) throw new Error('Bad photo data');
  const upper: Lab[] = [], lower: Lab[] = [];
  let sum = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const lab = hexToLab(`#${toHex(rgba[i] / 255)}${toHex(rgba[i + 1] / 255)}${toHex(rgba[i + 2] / 255)}`);
      sum += lab[0];
      if (y >= height * 0.5) lower.push(lab);
      else if (y >= height * 0.15) upper.push(lab);
    }
  }
  const mean = sum / (width * height);
  // A big colour in the upper half is most likely the wall, which is about to be painted over.
  // Shadows change a wall's lightness much more than its colour, so lightness counts for less.
  const walls = mainTones(upper).filter((t) => t.share >= 0.2);
  const isWall = (p: Lab) => walls.some((w) => Math.hypot((p[0] - w.lab[0]) * 0.4, p[1] - w.lab[1], p[2] - w.lab[2]) < 8);
  const keep = mainTones(lower).filter((t) => t.share >= 0.06 && !isWall(t.lab)).slice(0, 4);
  return {
    light: mean < 42 ? 'dark' : mean > 68 ? 'bright' : 'medium',
    keep: keep.map((t) => ({ hex: labToHex(t.lab), share: t.share })),
  };
}

// --- Choosing schemes -------------------------------------------------------

/** Accent lightness and strength for each mood, a soft and a deep version, and the hues that suit it. */
const MOOD: Record<Mood, { soft: [number, number]; deep: [number, number]; hues?: [number, number]; say: string }> = {
  Any: { soft: [66, 22], deep: [48, 28], say: '' },
  'Light and airy': { soft: [80, 13], deep: [70, 18], say: 'Pale colours keep it airy.' },
  Warm: { soft: [68, 30], deep: [52, 38], hues: [30, 95], say: 'Earthy tones make it feel warm.' },
  Calm: { soft: [72, 12], deep: [58, 15], hues: [120, 270], say: 'Quiet, greyed colours keep it calm.' },
  Bold: { soft: [48, 40], deep: [36, 38], say: 'One strong wall gives it character.' },
  Traditional: { soft: [55, 32], deep: [38, 30], hues: [25, 95], say: 'Rich colours give a classic look.' },
};
const LIKE_HUES: Record<Exclude<Like, 'Any' | 'Neutral'>, number[]> = {
  Blue: [265, 245, 225], Green: [140, 165, 118], Yellow: [88, 80, 96], Orange: [58, 66, 50], 'Red or pink': [28, 10, 38], Purple: [312, 325, 298],
};
/** Used when the photo has no clear colour to work from. */
const SAFE_HUES = [140, 250, 55, 195, 85, 20];

interface Main extends Lch { name: string }
const INSIDE: Main[] = [
  { name: 'warm white', l: 95, c: 4, h: 90 }, { name: 'ivory', l: 92, c: 10, h: 92 }, { name: 'soft beige', l: 86, c: 11, h: 80 },
  { name: 'cool white', l: 95, c: 2, h: 250 }, { name: 'pale grey', l: 86, c: 2.5, h: 250 },
];
const OUTSIDE: Main[] = [
  { name: 'cream', l: 89, c: 14, h: 88 }, { name: 'sandstone', l: 81, c: 16, h: 78 }, { name: 'light grey', l: 82, c: 3, h: 250 }, { name: 'warm white', l: 93, c: 5, h: 88 },
];

const isWarm = (h: number) => hueGap(h, 60) <= 60;

function colourName({ l, c, h }: Lch): string {
  if (c < 9) return l > 72 ? 'Soft grey' : l > 45 ? 'Stone' : 'Charcoal';
  if (h >= 345 || h < 20) return l > 60 ? 'Rose' : 'Berry';
  if (h < 45) return l > 60 ? 'Coral' : 'Brick red';
  if (h < 72) return l > 74 ? 'Peach' : l > 42 ? 'Terracotta' : 'Brown';
  if (h < 102) return l > 74 ? 'Sand' : l > 45 ? 'Ochre' : 'Brown';
  if (h < 125) return 'Olive';
  if (h < 175) return l > 50 ? 'Sage green' : 'Forest green';
  if (h < 218) return l > 60 ? 'Sea green' : 'Teal';
  if (h < 288) return l > 62 ? 'Sky blue' : l > 40 ? 'Blue' : 'Navy';
  return l > 60 ? 'Lilac' : 'Plum';
}

export interface Wishes { room: RoomType; mood: Mood; like: Like; light?: Light }

/** Up to `count` schemes, best first, each clearly different from the ones before it. */
export function suggestSchemes(look: PhotoLook, wishes: Wishes, count = 9): Scheme[] {
  const { room, mood, like } = wishes;
  const light = wishes.light ?? look.light;
  const outside = isOutside(room);
  const keep = look.keep.map((t) => ({ lab: hexToLab(t.hex), ...labToLch(hexToLab(t.hex)), share: t.share }));
  // The strongest colour that stays. Outside, green and blue are usually plants and sky.
  const anchor = keep.filter((t) => t.c >= 12 && !(outside && t.h > 95 && t.h < 290))
    .sort((a, b) => b.share * Math.min(b.c, 40) - a.share * Math.min(a.c, 40))[0];

  type Link = 'echo' | 'near' | 'contrast' | 'wish' | 'safe';
  const hues: { h: number; link: Link; w: number }[] =
    like === 'Neutral' ? [{ h: anchor?.h ?? 80, link: 'wish', w: 1 }, { h: 250, link: 'wish', w: 0.8 }]
    : like !== 'Any' ? LIKE_HUES[like].map((h, i) => ({ h, link: 'wish' as const, w: 1 - i * 0.1 }))
    : [
      ...(anchor ? [
        { h: anchor.h, link: 'echo' as const, w: 1 }, { h: anchor.h + 180, link: 'contrast' as const, w: 1 },
        { h: anchor.h + 150, link: 'contrast' as const, w: 0.85 }, { h: anchor.h + 35, link: 'near' as const, w: 0.8 }, { h: anchor.h - 35, link: 'near' as const, w: 0.75 },
      ] : []),
      ...SAFE_HUES.map((h, i) => ({ h, link: 'safe' as const, w: 0.6 - i * 0.03 })),
    ];

  const m = MOOD[mood];
  const lift = light === 'dark' && !outside ? 8 : 0;
  const strength = room === 'Kids Room' ? 1.25 : room === 'Office' || room === 'Bedroom' ? 0.85 : 1;

  type Option = { name: string; main: Main; accent: Lch; link: Link; score: number; mainLab: Lab; accentLab: Lab };
  const options: Option[] = [];
  for (const { h: rawHue, link, w } of hues) {
    for (const [i, [l, c]] of [m.soft, m.deep].entries()) {
      const h = wrap(rawHue);
      const accent: Lch = { l: Math.min(88, l + lift), c: like === 'Neutral' ? 5 : c * strength, h };
      const accentLab = lchToLab(accent);
      for (const main of outside ? OUTSIDE : INSIDE) {
        const mainLab = lchToLab(main);
        let score = w;
        if (m.hues && like !== 'Neutral') score += h >= m.hues[0] && h <= m.hues[1] ? 0.8 : -0.5;
        score += isWarm(h) === isWarm(main.h) ? 0.3 : 0;
        if (anchor && isWarm(anchor.h)) score += isWarm(main.h) ? 0.35 : 0; // cold grey beside wood or beige tiles looks dull
        if (mood === 'Warm' || mood === 'Traditional') score += isWarm(main.h) ? 0.3 : -0.3;
        if (light === 'dark' && !outside) score += main.l >= 92 ? 0.5 : -0.8;
        if (light === 'bright' && main.l < 92) score += 0.2;
        if (deltaE(mainLab, accentLab) < 18) score -= 1; // an accent wall nobody would notice
        if (keep.some((t) => t.share >= 0.12 && deltaE(t.lab, accentLab) < 9)) score -= 0.6; // furniture would disappear into it
        options.push({ name: `${colourName(accent)} and ${main.name}`, main, accent, link, score: score - i * 0.05, mainLab, accentLab });
      }
    }
  }

  const picked: Option[] = [];
  while (picked.length < count && options.length) {
    let at = 0, best = -Infinity;
    options.forEach((o, i) => {
      // Marked down for looking like something already on the list.
      const same = picked.reduce((worst, p) => Math.max(worst,
        Math.max(0, 1 - deltaE(o.accentLab, p.accentLab) / 35) + (o.main === p.main ? 0.4 : 0) + (o.name === p.name ? 1 : 0)), 0);
      if (o.score - same * 1.5 > best) { best = o.score - same * 1.5; at = i; }
    });
    picked.push(options.splice(at, 1)[0]);
  }

  return picked.map(({ name, main, accent, link }) => {
    const from = anchor ? colourName(anchor).toLowerCase() : '';
    const why = link === 'echo' ? `Picks up the ${from} already in the photo.`
      : link === 'contrast' ? `Sets off the ${from} already in the photo.`
      : link === 'near' ? `Sits close to the ${from} in the photo, so they blend.`
      : link === 'wish' ? (like === 'Neutral' ? 'Neutral, so it goes with most furniture.' : `Built around ${like.toLowerCase()}, as asked.`)
      : 'A safe mix that goes with most things.';
    const lighting = light === 'dark' && !outside ? 'Light main walls help a dark room.' : '';
    return {
      name,
      reason: [why, m.say, lighting].filter(Boolean).join(' '),
      colours: {
        main: labToHex(lchToLab(main)),
        accent: labToHex(lchToLab(accent)),
        ...(outside ? {} : { ceiling: '#FFFFFF' }),
        trim: labToHex(lchToLab(outside ? { l: 34, c: 7, h: 60 } : mood === 'Traditional' ? { l: 36, c: 18, h: 58 } : { l: 96, c: 2, h: 90 })),
      },
    };
  });
}
