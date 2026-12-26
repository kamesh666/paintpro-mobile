import { useId, useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Props = TextInputProps & {
  label: string; error?: string | null; hint?: string;
  /** Small icon inside the box, on the left. */
  icon?: IconName;
  /** A password box with a show/hide eye. */
  password?: boolean;
  /** To move the cursor here from the field before. */
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Field({ label, error, hint, style, icon, password, ...rest }: Props) {
  const { colors } = useTheme();
  const id = useId();
  const [shown, setShown] = useState(false);
  const input = (
    <TextInput
      accessibilityLabelledBy={id}
      accessibilityLabel={label}
      placeholderTextColor={colors.ink3}
      maxFontSizeMultiplier={1.3}
      secureTextEntry={password ? !shown : undefined}
      autoCapitalize={password ? 'none' : undefined}
      {...rest}
      style={[
        styles.input,
        { borderColor: error ? colors.bad : colors.line, backgroundColor: colors.surface, color: colors.ink },
        (icon || password) && { paddingLeft: icon ? 42 : 14, paddingRight: password ? 48 : 14 },
        style,
      ]}
    />
  );
  return (
    <View style={styles.wrap}>
      <AppText variant="label" nativeID={id}>{label}</AppText>
      {icon || password ? (
        <View style={{ justifyContent: 'center' }}>
          {input}
          {icon ? <View pointerEvents="none" style={styles.lead}><Icon name={icon} size={18} color={colors.ink3} /></View> : null}
          {password ? (
            <Pressable onPress={() => setShown((v) => !v)} hitSlop={8} style={styles.eye}
              accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'}>
              <Icon name={shown ? 'eyeOff' : 'eye'} size={19} color={colors.ink3} />
            </Pressable>
          ) : null}
        </View>
      ) : input}
      {error ? <AppText variant="caption" tone="bad">{error}</AppText> : hint ? <AppText variant="caption">{hint}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  lead: { position: 'absolute', left: 14 },
  eye: { position: 'absolute', right: 6, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: font.regular, fontSize: 16 },
});
