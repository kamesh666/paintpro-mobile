import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { font, touch } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

/**
 * One full-screen setup step: slim bar, step progress, a title, the fields, and the main
 * button fixed at the bottom. Android is edge-to-edge, so it needs `padding` there too:
 * without it the keyboard covers the fields and the button.
 */
export function SetupFrame({ title, subtitle, step, steps, onBack, action, onAction, footer, children }: {
  title: string; subtitle?: string;
  /** Which step this is, from 1. Leave both out for a single screen. */
  step?: number; steps?: number;
  onBack?: () => void;
  /** Small link at the top right (Sign in, Sign out). */
  action?: string; onAction?: () => void;
  footer: ReactNode; children?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior="padding">
      <View style={[styles.bar, { paddingTop: insets.top + 4 }]}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.back}>
            <Icon name="back" size={24} color={colors.accInk} strokeWidth={2.4} />
          </Pressable>
        ) : <View style={{ width: 16 }} />}
        <AppText variant="label" tone="ink3" style={{ flex: 1 }}>{step && steps ? `Step ${step} of ${steps}` : ''}</AppText>
        {action ? (
          <Pressable accessibilityRole="button" onPress={onAction} style={styles.action}>
            <AppText style={{ fontSize: 15, lineHeight: 20, fontFamily: font.semibold, color: colors.accInk }}>{action}</AppText>
          </Pressable>
        ) : null}
      </View>
      {step && steps ? (
        <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: steps }, (_, i) => (
            <View key={i} style={[styles.seg, { backgroundColor: i < step ? colors.acc : colors.line2 }]} />
          ))}
        </View>
      ) : null}

      <ScrollView key={step} style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <AppText variant="largeTitle" accessibilityRole="header" style={{ fontSize: 26, lineHeight: 32 }}>{title}</AppText>
          {subtitle ? <AppText tone="ink2">{subtitle}</AppText> : null}
        </View>
        {children}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>{footer}</View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, minHeight: touch },
  back: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: touch, paddingHorizontal: 16, justifyContent: 'center' },
  track: { flexDirection: 'row', gap: 6, paddingHorizontal: 20, paddingTop: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  body: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 24, gap: 20 },
  footer: { paddingHorizontal: 20, paddingTop: 10, gap: 4 },
});
