import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius, touch } from '@/theme/tokens';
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
  const fg = variant === 'primary' || variant === 'destructive' ? colors.onAcc : variant === 'ghost' ? colors.accInk : colors.ink;
  const bg = variant === 'primary' ? colors.acc : variant === 'destructive' ? colors.bad : variant === 'ghost' ? 'transparent' : colors.surface;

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
        { backgroundColor: bg, opacity: inactive ? 0.5 : pressed ? 0.7 : 1 },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.line2 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <AppText variant="bodyMedium" style={{ color: fg, fontFamily: variant === 'secondary' ? font.medium : font.semibold, fontSize: compact ? 13 : 15 }}>
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: touch, borderRadius: radius.control, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  compact: { minHeight: 36, paddingHorizontal: 12 },
  full: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
