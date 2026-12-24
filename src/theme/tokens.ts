/**
 * Tokens matched to the "Mobile app" page of the PaintPro design canvas:
 * light grey ground, white rounded cards with a soft shadow, system blue accent,
 * Inter type (the canvas's fallback for SF Pro), pill chips and gradient tiles.
 * Tints are precomputed: React Native has no color-mix().
 */
export const light = {
  canvas: '#F5F5F7',
  surface: '#FFFFFF',
  /** Pressed rows, input fills (canvas --fill). */
  wash: '#F0F0F2',
  /** Segmented track, stepper buttons (canvas --fill-2). */
  wash2: '#E8E8ED',
  wash3: '#E3E3E8',
  line: '#E5E5EA',
  line2: '#D1D1D6',
  rowLine: '#EBEBEF',
  ink: '#1D1D1F',
  ink2: '#515154',
  ink3: '#6E6E73',
  inverse: '#1D1D1F',
  acc: '#0071E3',
  accInk: '#0058B0',
  onAcc: '#FFFFFF',
  accWash: '#E6F1FC',
  accWashInk: '#0058B0',
  ok: '#248A3D',
  warn: '#F08A00',
  warnText: '#9A4600',
  bad: '#D70015',
  purple: '#8E44D6',
  chipOkBg: '#E3F4E7', chipOkFg: '#1A7334',
  chipWarnBg: '#FDEFD9', chipWarnFg: '#9A4600',
  chipBadBg: '#FCE5E7', chipBadFg: '#C1000F',
  chipAccBg: '#E6F1FC', chipAccFg: '#0058B0',
  chipMuteBg: '#EBEBEF', chipMuteFg: '#48484A',
  shiftOffBg: '#FCE5E7', shiftOffLine: '#F5C2C7', shiftOffFg: '#C1000F',
  bannerBg: '#FDEFD9', bannerFg: '#9A4600',
  /** Tab bar ground (canvas --glass). */
  glass: 'rgba(255,255,255,0.92)',
  /** Main call to action: the dark pill button (Airtel-style redesign). */
  cta: '#1D1D1F',
  onCta: '#FFFFFF',
  /** Unselected tiles in a tile row, and the floating tab bar's ground. */
  tile: '#E8EBF2',
  scrim: 'rgba(0,0,0,0.4)',
  shadow: '0px 1px 2px rgba(0,0,0,0.04), 0px 6px 20px rgba(0,0,0,0.05)',
  shadowLift: '0px 8px 18px rgba(0,0,0,0.12)',
};

export type Palette = typeof light;

export const dark: Palette = {
  canvas: '#000000',
  surface: '#1C1C1E',
  wash: '#232325',
  wash2: '#2C2C2E',
  wash3: '#3A3A3C',
  line: '#2C2C2E',
  line2: '#3A3A3C',
  rowLine: '#2C2C2E',
  ink: '#F5F5F7',
  ink2: '#C7C7CC',
  ink3: '#A1A1A6',
  inverse: '#2C2C2E',
  acc: '#0A84FF',
  accInk: '#64B5FF',
  onAcc: '#FFFFFF',
  accWash: '#0F2A47',
  accWashInk: '#8EC8FF',
  ok: '#30D158',
  warn: '#FF9F0A',
  warnText: '#FF9F0A',
  bad: '#FF6961',
  purple: '#BF5AF2',
  chipOkBg: '#0F3319', chipOkFg: '#30D158',
  chipWarnBg: '#3A2700', chipWarnFg: '#FF9F0A',
  chipBadBg: '#3F1210', chipBadFg: '#FF6961',
  chipAccBg: '#0F2A47', chipAccFg: '#8EC8FF',
  chipMuteBg: '#2C2C2E', chipMuteFg: '#C7C7CC',
  shiftOffBg: '#3F1210', shiftOffLine: '#5C1F1B', shiftOffFg: '#FF6961',
  bannerBg: '#3A2700', bannerFg: '#FF9F0A',
  glass: 'rgba(28,28,30,0.94)',
  cta: '#F5F5F7',
  onCta: '#000000',
  tile: '#2C2C2E',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '0px 0px 0px 1px rgba(255,255,255,0.06)',
  shadowLift: '0px 0px 0px 1px rgba(255,255,255,0.12)',
};

/** Decorative only: tile icons, section markers, charts. White icons sit on these. */
export const moduleChip = {
  overview: '#8E8E93',
  people: '#34C759',
  sites: '#0A84FF',
  money: '#0A7C5A',
  stock: '#5E5CE6',
  colour: '#FF375F',
} as const;

/** Gradient grounds for quick actions, avatars and calculator heroes (white text on top). */
export const gradient = {
  green: 'linear-gradient(135deg, #34C759, #0A7C5A)',
  purple: 'linear-gradient(135deg, #AF52DE, #5E5CE6)',
  blue: 'linear-gradient(135deg, #0A84FF, #30B0C7)',
  sunset: 'linear-gradient(135deg, #FF9F0A, #FF375F)',
  amber: 'linear-gradient(135deg, #FF9F0A, #C25E00)',
  slate: 'linear-gradient(135deg, #6F767B, #3A3A3C)',
} as const;

export const radius = { control: 12, card: 20, sheet: 20, chip: 999, tile: 18 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const touch = 44;

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** Type scale from the Airtel-style redesign: 22 titles, 16 row titles, 15 body, 12 spaced capital labels, 11 tab labels. */
export const type = {
  largeTitle: { fontSize: 22, lineHeight: 28, fontFamily: font.bold, letterSpacing: -0.4 },
  title: { fontSize: 22, lineHeight: 28, fontFamily: font.bold, letterSpacing: -0.4 },
  title2: { fontSize: 19, lineHeight: 24, fontFamily: font.bold, letterSpacing: -0.2 },
  title3: { fontSize: 17, lineHeight: 22, fontFamily: font.semibold },
  body: { fontSize: 15, lineHeight: 21, fontFamily: font.regular },
  bodyMedium: { fontSize: 15, lineHeight: 21, fontFamily: font.semibold },
  label: { fontSize: 13, lineHeight: 18, fontFamily: font.semibold },
  section: { fontSize: 12, lineHeight: 16, fontFamily: font.bold, textTransform: 'uppercase' as const, letterSpacing: 1 },
  figure: { fontSize: 26, lineHeight: 32, fontFamily: font.bold, letterSpacing: -0.8, fontVariant: ['tabular-nums'] as const },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  small: { fontSize: 11, lineHeight: 14, fontFamily: font.bold },
} as const;

export type TypeVariant = keyof typeof type;
