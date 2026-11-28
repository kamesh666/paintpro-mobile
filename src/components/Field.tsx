import { useId } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius, touch } from '@/theme/tokens';
import { AppText } from './AppText';

type Props = TextInputProps & { label: string; error?: string | null; hint?: string };

export function Field({ label, error, hint, style, ...rest }: Props) {
  const { colors } = useTheme();
  const id = useId();
  return (
    <View style={styles.wrap}>
      <AppText variant="label" nativeID={id}>{label}</AppText>
      <TextInput
        accessibilityLabelledBy={id}
        accessibilityLabel={label}
        placeholderTextColor={colors.ink3}
        maxFontSizeMultiplier={1.3}
        {...rest}
        style={[
          styles.input,
          { borderColor: error ? colors.bad : colors.line2, backgroundColor: colors.surface, color: colors.ink },
          style,
        ]}
      />
      {error ? <AppText variant="caption" tone="bad">{error}</AppText> : hint ? <AppText variant="caption">{hint}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: { minHeight: touch, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 12, fontFamily: font.regular, fontSize: 15 },
});
