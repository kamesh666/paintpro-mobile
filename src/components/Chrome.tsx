import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, touch } from '@/theme/tokens';
import { useSync } from '@/data/SyncProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Canvas-coloured scroll screen with the section gap from the designs. */
export function Screen({ children, scroll = true, contentGap = 16, ...rest }: { children: ReactNode; scroll?: boolean; contentGap?: number } & ScrollViewProps) {
  const { colors } = useTheme();
  if (!scroll) return <View style={{ flex: 1, backgroundColor: colors.canvas }}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={{ gap: contentGap, paddingBottom: 24 }}
      keyboardShouldPersistTaps="handled" {...rest}>
      {children}
    </ScrollView>
  );
}

/** Large-title header (canvas `.hd`): subtitle above, title, optional right side. */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hd, { paddingTop: insets.top + 8 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
        <AppText variant="largeTitle" accessibilityRole="header" numberOfLines={2}>{title}</AppText>
      </View>
      {right ? <View style={styles.hdRight}>{right}</View> : null}
    </View>
  );
}

/** Back bar for stack screens (canvas `.nav`). */
export function NavBar({ title, onBack, transparent, right }: { title?: string; onBack?: () => void; transparent?: boolean; right?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { paddingTop: insets.top + 4, backgroundColor: transparent ? 'transparent' : colors.surface,
      borderBottomColor: transparent ? 'transparent' : colors.line }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? (() => router.back())} style={styles.ib}>
        <Icon name="back" color={colors.ink} strokeWidth={2} />
      </Pressable>
      <View style={{ flex: 1 }}>{title ? <AppText variant="title2" numberOfLines={1}>{title}</AppText> : null}</View>
      {right}
    </View>
  );
}

/** ✓ Synced · ↻ 3 waiting · ⚠ 1 failed · Offline (guide §9). Tapping opens Settings → Sync. */
export function SyncBadge() {
  const { colors } = useTheme();
  const { pending, failed, online, syncing } = useSync();
  const state = failed > 0 ? 'failed' : pending > 0 || syncing ? 'waiting' : !online ? 'offline' : 'synced';
  const label = {
    synced: 'Synced',
    waiting: syncing && pending === 0 ? 'Syncing' : `${pending} waiting`,
    failed: `${failed} failed`,
    offline: 'Offline',
  }[state];
  const fg = state === 'synced' ? colors.chipOkFg : state === 'failed' ? colors.chipBadFg : colors.chipWarnFg;
  const dot = state === 'synced' ? colors.ok : state === 'failed' ? colors.bad : colors.warn;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Sync status: ${label}`} onPress={() => router.push('/more/settings')}
      hitSlop={8} style={[styles.sync, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <AppText variant="small" style={{ color: fg }}>{label}</AppText>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.seg, { borderColor: colors.line2 }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[styles.segItem, on && { backgroundColor: colors.acc }]}>
            <AppText variant="label" style={{ color: on ? colors.onAcc : colors.ink, fontSize: 13 }}>{o.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MoneyText({ amount, variant = 'title3', tone }: { amount: number; variant?: 'title3' | 'figure' | 'body'; tone?: 'ink' | 'warn' | 'bad' | 'ok' }) {
  return <AppText variant={variant} tone={tone} numeric>{formatINR(amount)}</AppText>;
}

/** Amber notice strip (canvas `.banner`). */
export function Banner({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: colors.bannerBg }]} accessibilityRole="alert">
      <Icon name="alert" size={18} color={colors.bannerFg} />
      <AppText variant="caption" style={{ color: colors.bannerFg, flex: 1 }}>{children}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  hd: { paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  hdRight: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 },
  nav: { paddingHorizontal: 4, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 2, borderBottomWidth: 1 },
  ib: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  sync: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.control, overflow: 'hidden' },
  segItem: { paddingHorizontal: 10, minHeight: 32, justifyContent: 'center' },
  banner: { marginHorizontal: 16, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
});
