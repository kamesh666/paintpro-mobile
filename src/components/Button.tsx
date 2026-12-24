import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Props = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'destructive' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  full?: boolean;
  compact?: boolean;
  /** Read by screen readers when the visible label isn't enough. */
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, full, compact, accessibilityHint, style }: Props) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  // Primary is the dark pill from the redesign; secondary sits on a grey fill and destructive on a red tint.
  const fg = variant === 'primary' ? colors.onCta : variant === 'destructive' ? colors.chipBadFg : variant === 'ghost' ? colors.accInk : colors.ink;
  const bg = variant === 'primary' ? colors.cta : variant === 'destructive' ? colors.chipBadBg : variant === 'ghost' ? 'transparent' : colors.wash2;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      accessibilityHint={accessibilityHint}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        full && styles.full,
        { backgroundColor: bg, opacity: inactive ? 0.5 : 1, transform: [{ scale: pressed && !inactive ? 0.97 : 1 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <AppText variant="bodyMedium" style={{ color: fg, fontFamily: font.bold, fontSize: compact ? 14 : 16, lineHeight: compact ? 18 : 21 }}>
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 50, borderRadius: 999, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  compact: { minHeight: 36, borderRadius: radius.chip, paddingHorizontal: 14 },
  full: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
