import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

type Tone = 'acc' | 'ok' | 'warn' | 'bad';

/** Progress bar (canvas `.bar`); several segments stack left to right. */
export function Bar({ segments, height = 6, label }: { segments: { pct: number; tone?: Tone }[]; height?: number; label?: string }) {
  const { colors } = useTheme();
  const fill: Record<Tone, string> = { acc: colors.acc, ok: colors.ok, warn: colors.warn, bad: colors.bad };
  let left = 100;
  return (
    <View accessible={!!label} accessibilityLabel={label} accessibilityRole={label ? 'progressbar' : undefined}
      style={{ height, borderRadius: height / 2, backgroundColor: colors.wash3, overflow: 'hidden', flexDirection: 'row' }}>
      {segments.map((s, i) => {
        const w = Math.max(0, Math.min(left, s.pct));
        left -= w;
        return <View key={i} style={{ width: `${w}%`, backgroundColor: fill[s.tone ?? 'acc'] }} />;
      })}
    </View>
  );
}
