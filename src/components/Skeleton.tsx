import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

/**
 * Grey placeholder shapes shown while a screen loads, in the layout the content will have
 * (big apps do this instead of a spinner or "Loading…": the wait feels shorter).
 * All blocks inside one placeholder pulse together; no pulse when Reduce motion is on.
 */
const Pulse = createContext<Animated.Value | null>(null);

function PulseRoot({ children, label = 'Loading' }: { children: ReactNode; label?: string }) {
  const [v] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.55, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]));
      loop.start();
    }).catch(() => {});
    return () => { cancelled = true; loop?.stop(); };
  }, [v]);
  return (
    <Pulse.Provider value={v}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>{children}</View>
    </Pulse.Provider>
  );
}

/** One grey block. */
export function Skeleton({ width = '100%', height = 14, r = 6, style }: { width?: DimensionValue; height?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const v = useContext(Pulse);
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: colors.wash2, opacity: v ?? 0.7 }, style]} />;
}

function Row({ i }: { i: number }) {
  // Vary the widths a little so it reads as text, not a grid.
  const w = ['62%', '48%', '70%', '55%', '40%', '66%'][i % 6] as DimensionValue;
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width={w} height={15} />
        <Skeleton width="38%" height={11} />
      </View>
      <Skeleton width={64} height={18} />
    </View>
  );
}

/** A list card of rows, optionally with figure cards above it (rows = 0 for figures only). */
export function ListSkeleton({ rows = 5, figures = 0, label }: { rows?: number; figures?: number; label?: string }) {
  const { colors } = useTheme();
  return (
    <PulseRoot label={label}>
      <View style={{ gap: 14 }}>
        {figures ? (
          <View style={s.figs}>
            {Array.from({ length: figures }, (_, i) => (
              <View key={i} style={[s.fig, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
                <Skeleton width="55%" height={11} />
                <Skeleton width="70%" height={24} r={8} />
              </View>
            ))}
          </View>
        ) : null}
        {rows > 0 ? <View style={[s.list, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
          {Array.from({ length: rows }, (_, i) => (
            <View key={i} style={i < rows - 1 ? { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.rowLine } : null}><Row i={i} /></View>
          ))}
        </View> : null}
      </View>
    </PulseRoot>
  );
}

/** A whole detail screen: large title, figures and a list. Put it under the screen's NavBar. */
export function ScreenSkeleton({ label }: { label?: string }) {
  return (
    <View style={{ gap: 16, paddingTop: 4 }}>
      <PulseRoot label={label}>
        <View style={{ paddingHorizontal: 16, gap: 8 }}>
          <Skeleton width="58%" height={30} r={8} />
          <Skeleton width="36%" height={12} />
        </View>
      </PulseRoot>
      <ListSkeleton figures={2} rows={4} label={label} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60 },
  figs: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  fig: { flexBasis: '46%', flexGrow: 1, padding: 16, gap: 10, borderRadius: radius.card },
  list: { marginHorizontal: 16, borderRadius: radius.card, overflow: 'hidden' },
});
