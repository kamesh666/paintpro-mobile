import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

/** Progress ring from the Projects artboard: grey track, rounded coloured arc starting at 12 o'clock. */
export function Ring({ pct, color, size = 56, stroke = 7, label }: { pct: number; color: string; size?: number; stroke?: number; label?: string }) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <View accessible={!!label} accessibilityLabel={label} accessibilityRole={label ? 'progressbar' : undefined}
      style={{ width: size, height: size, transform: [{ rotate: '-90deg' }] }}>
      <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.wash2} strokeWidth={stroke} />
        {p > 0 ? (
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - p / 100)} />
        ) : null}
      </Svg>
    </View>
  );
}
