/**
 * Site calculators from the "Calculators" artboard. Pure, so the numbers are tested.
 * Rates are the artboard's defaults; the screen lets you change the quantities only.
 */

/** Steel: weight per metre = d² ÷ 162 (d in mm, IS 1786 rule of thumb). */
export function steel(input: { dia: number; bars: number; length: number; labourPerKg?: number; steelPerKg?: number }) {
  const { dia, bars, length, labourPerKg = 9, steelPerKg = 68 } = input;
  const kgPerM = (dia * dia) / 162;
  const totalLength = bars * length;
  const kg = totalLength * kgPerM;
  return { kgPerM, totalLength, kg, labour: kg * labourPerKg, material: kg * steelPerKg };
}

export const TILE_SIZES = {
  s1: { w: 1, h: 1, perBox: 10, label: '1 × 1 ft' },
  s2: { w: 2, h: 2, perBox: 4, label: '2 × 2 ft' },
  s24: { w: 2, h: 4, perBox: 2, label: '2 × 4 ft' },
} as const;
export type TileSize = keyof typeof TILE_SIZES;

/** Floor tiles for an L × W ft room, rounded up, with wastage and adhesive at one bag per 40 sqft. */
export function tiles(input: { size: TileSize; length: number; width: number; wastagePct: number; ratePerSqft?: number }) {
  const { size, length, width, wastagePct, ratePerSqft = 48 } = input;
  const t = TILE_SIZES[size];
  const area = length * width;
  const withWaste = area * (1 + wastagePct / 100);
  const count = Math.ceil(withWaste / (t.w * t.h));
  return { area, count, boxes: Math.ceil(count / t.perBox), adhesiveBags: Math.ceil(area / 40), cost: withWaste * ratePerSqft };
}

export const GRADES = { M15: [1, 2, 4], M20: [1, 1.5, 3], M25: [1, 1, 2] } as const;
export type Grade = keyof typeof GRADES;

/** Nominal mix: dry volume = wet × 1.54; one 50 kg bag = 0.0347 m³ (28.8 bags per m³); 1 m³ = 35.31 cft. */
export function concrete(input: { grade: Grade; length: number; width: number; depth: number }) {
  const { grade, length, width, depth } = input;
  const [c, s, a] = GRADES[grade];
  const sum = c + s + a;
  const volume = length * width * depth;
  const dry = volume * 1.54;
  const bags = (dry * c / sum) * 28.8;
  return { volume, bags, sandCft: (dry * s / sum) * 35.31, aggregateCft: (dry * a / sum) * 35.31, cementKg: bags * 50, mix: `${c} : ${s} : ${a}` };
}
