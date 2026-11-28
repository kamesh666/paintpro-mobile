/**
 * Monsoon Blue tokens, matched to the "PaintPro Mobile Screens" design canvas
 * (shared stylesheet) and the web app's src/index.css.
 * Tints are precomputed: React Native has no color-mix().
 */
export const light = {
  canvas: '#E9EEF4',
  surface: '#FFFFFF',
  wash: '#F4F7FA',
  wash2: '#EBF0F6',
  wash3: '#DFE6EF',
  line: '#D5DEE8',
  line2: '#B9C6D6',
  rowLine: '#EBF0F6',
  ink: '#142033',
  ink2: '#45536A',
  ink3: '#5F6C84',
  inverse: '#142033',
  acc: '#2F5F98',
  accInk: '#2F5F98',
  onAcc: '#FFFFFF',
  accWash: '#D8E4F1',
  accWashInk: '#28527F',
  ok: '#2D7340',
  warn: '#A0600C',
  warnText: '#8F560B',
  bad: '#B3362B',
  chipOkBg: '#E1EFE4', chipOkFg: '#245E34',
  chipWarnBg: '#F7EBD9', chipWarnFg: '#7F4C08',
  chipBadBg: '#F8E2E0', chipBadFg: '#9A2D24',
  chipAccBg: '#E0E9F4', chipAccFg: '#28527F',
  chipMuteBg: '#EBF0F6', chipMuteFg: '#45536A',
  shiftOffBg: '#F8E2E0', shiftOffLine: '#EBC3BF', shiftOffFg: '#9A2D24',
  bannerBg: '#F7EBD9', bannerFg: '#6E4207',
  scrim: 'rgba(20,32,51,0.5)',
};

export type Palette = typeof light;

export const dark: Palette = {
  canvas: '#0F1520',
  surface: '#161E2B',
  wash: '#1A2331',
  wash2: '#1F2938',
  wash3: '#263244',
  line: '#253042',
  line2: '#344157',
  rowLine: '#1F2938',
  ink: '#E4EAF2',
  ink2: '#B4C0D0',
  ink3: '#8E9BB0',
  inverse: '#22304A',
  acc: '#3A6FAD',
  accInk: '#8DB4E6',
  onAcc: '#FFFFFF',
  accWash: '#1C2E47',
  accWashInk: '#A9C7EE',
  ok: '#7CC48F',
  warn: '#E2A94F',
  warnText: '#E2A94F',
  bad: '#EE8A80',
  chipOkBg: '#183424', chipOkFg: '#8FD3A2',
  chipWarnBg: '#3A2A12', chipWarnFg: '#EDB766',
  chipBadBg: '#3D1C1A', chipBadFg: '#F29A90',
  chipAccBg: '#1C2E47', chipAccFg: '#A9C7EE',
  chipMuteBg: '#1F2938', chipMuteFg: '#B4C0D0',
  shiftOffBg: '#3D1C1A', shiftOffLine: '#5A2A27', shiftOffFg: '#F29A90',
  bannerBg: '#3A2A12', bannerFg: '#EDB766',
  scrim: 'rgba(0,0,0,0.6)',
};

/** Decorative only: tab icons, section markers, charts. */
export const moduleChip = {
  overview: '#56627D',
  people: '#B7832A',
  sites: '#4F84B8',
  money: '#6A6FC4',
  stock: '#3F8380',
  colour: '#9C5A96',
} as const;

export const radius = { control: 6, card: 10, sheet: 12, chip: 3 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const touch = 44;

export const font = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
} as const;

/** Type scale from guide §12 and the canvas stylesheet. */
export const type = {
  largeTitle: { fontSize: 28, lineHeight: 34, fontFamily: font.semibold, letterSpacing: -0.28 },
  title: { fontSize: 20, lineHeight: 26, fontFamily: font.semibold },
  title2: { fontSize: 17, lineHeight: 24, fontFamily: font.semibold },
  title3: { fontSize: 15, lineHeight: 22, fontFamily: font.semibold },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontFamily: font.medium },
  label: { fontSize: 13, lineHeight: 18, fontFamily: font.medium },
  section: { fontSize: 13, lineHeight: 18, fontFamily: font.semibold },
  figure: { fontSize: 22, lineHeight: 28, fontFamily: font.semibold, fontVariant: ['tabular-nums'] as const },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  small: { fontSize: 12, lineHeight: 16, fontFamily: font.semibold },
} as const;

export type TypeVariant = keyof typeof type;
