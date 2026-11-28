import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { type, type TypeVariant } from '@/theme/tokens';
import type { Palette } from '@/theme/tokens';

export type Tone = 'ink' | 'ink2' | 'ink3' | 'acc' | 'ok' | 'warn' | 'bad' | 'onAcc';

const toneColor = (c: Palette, tone: Tone): string =>
  ({ ink: c.ink, ink2: c.ink2, ink3: c.ink3, acc: c.accInk, ok: c.ok, warn: c.warnText, bad: c.bad, onAcc: c.onAcc })[tone];

type Props = TextProps & { variant?: TypeVariant; tone?: Tone; numeric?: boolean };

export function AppText({ variant = 'body', tone, numeric, style, ...rest }: Props) {
  const { colors } = useTheme();
  const defaultTone: Tone = variant === 'caption' ? 'ink3' : variant === 'section' || variant === 'label' ? 'ink2' : 'ink';
  const s: TextStyle[] = [type[variant] as TextStyle, { color: toneColor(colors, tone ?? defaultTone) }];
  if (numeric) s.push({ fontVariant: ['tabular-nums'] });
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[...s, style]} />;
}
