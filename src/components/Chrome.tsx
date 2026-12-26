import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { goBack } from './tabOrigins';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius, touch } from '@/theme/tokens';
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

/**
 * Slim top bar from the Airtel-style redesign: optional back link, a small grey line
 * above a 22 px bold title, and right-side actions (search, an outlined pill).
 */
export function ScreenHeader({ title, subtitle, right, back, onBack }: {
  title: string; subtitle?: string; right?: ReactNode; back?: string; onBack?: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hd, { paddingTop: insets.top + 8 }]}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${back}`} onPress={onBack ?? (() => goBack())}
          hitSlop={8} style={styles.backLink}>
          <Icon name="back" size={22} color={colors.accInk} strokeWidth={2.4} />
          <AppText style={{ fontSize: 17, lineHeight: 22, color: colors.accInk }}>{back}</AppText>
        </Pressable>
      ) : null}
      <View style={styles.hdRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {subtitle ? <AppText variant="caption" tone="ink3" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontFamily: font.medium }}>{subtitle}</AppText> : null}
          <AppText variant="largeTitle" accessibilityRole="header" numberOfLines={2}>{title}</AppText>
        </View>
        {right ? <View style={styles.hdRight}>{right}</View> : null}
      </View>
    </View>
  );
}

/** Modal-style bar: Cancel on the left, centred title, optional action on the right (Work entry, Daily report). */
export function ModalBar({ title, cancel = 'Cancel', onCancel, action, onAction, actionDisabled }: {
  title: string; cancel?: string; onCancel?: () => void; action?: string; onAction?: () => void; actionDisabled?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.modal, { paddingTop: insets.top }]}>
      <Pressable accessibilityRole="button" onPress={onCancel ?? (() => goBack())} hitSlop={8} style={styles.modalSide}>
        <AppText style={{ fontSize: 17, lineHeight: 22, color: colors.accInk }}>{cancel}</AppText>
      </Pressable>
      <AppText variant="title3" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</AppText>
      <View style={[styles.modalSide, { alignItems: 'flex-end' }]}>
        {action ? (
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: actionDisabled }} disabled={actionDisabled} onPress={onAction} hitSlop={8}>
            <AppText style={{ fontSize: 17, lineHeight: 22, fontFamily: font.bold, color: actionDisabled ? colors.ink3 : colors.accInk }}>{action}</AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Back bar for stack screens: blue chevron, title, no fill (blends into the grey ground). */
export function NavBar({ title, onBack, transparent, right }: { title?: string; onBack?: () => void; transparent?: boolean; right?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { paddingTop: insets.top + 4, backgroundColor: transparent ? 'transparent' : colors.canvas }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? (() => goBack())} style={styles.ib}>
        <Icon name="back" size={24} color={colors.accInk} strokeWidth={2.4} />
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
      hitSlop={8} style={[styles.sync, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <AppText variant="small" style={{ color: fg, fontSize: 12 }}>{label}</AppText>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.seg, { backgroundColor: colors.wash2 }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[styles.segItem, on && { backgroundColor: colors.surface, boxShadow: '0px 1px 3px rgba(0,0,0,0.15)' }]}>
            <AppText variant="label" numberOfLines={1} style={{ color: colors.ink, fontSize: 13 }}>{o.label}</AppText>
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
      <AppText variant="label" style={{ color: colors.bannerFg, flex: 1 }}>{children}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  hd: { paddingHorizontal: 20, paddingBottom: 2, gap: 4 },
  hdRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  hdRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -8, alignSelf: 'flex-start', minHeight: 32 },
  modal: { paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  modalSide: { width: 80, paddingHorizontal: 8, minHeight: touch, justifyContent: 'center' },
  nav: { paddingHorizontal: 4, paddingBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 2 },
  ib: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  sync: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  seg: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 2 },
  segItem: { flexGrow: 1, paddingHorizontal: 10, minHeight: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  banner: { marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, flexDirection: 'row', gap: 10, alignItems: 'center' },
});

/**
 * Bottom action bar inside a task (project page): replaces the app tab bar there, like a
 * shopping app's cart tray. Holds the one or two things you most likely want to do next.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12),
      borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.line, backgroundColor: colors.surface }}>
      {children}
    </View>
  );
}
