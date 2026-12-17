import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Floating + button (canvas `.fab`), sits above the tab bar. */
export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.fab, { backgroundColor: colors.acc, boxShadow: colors.shadowLift, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
      <Icon name="plus" size={24} color={colors.onAcc} strokeWidth={2.2} />
    </Pressable>
  );
}

export function SearchField({ value, onChange, placeholder, autoFocus, onSubmit }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; onSubmit?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.search, { backgroundColor: colors.wash2 }]}>
      <Icon name="search" size={18} color={colors.ink3} strokeWidth={2} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.ink3}
        accessibilityLabel={placeholder} autoCorrect={false} clearButtonMode="while-editing" maxFontSizeMultiplier={1.3}
        autoFocus={autoFocus} returnKeyType="search" onSubmitEditing={onSubmit}
        style={{ flex: 1, color: colors.ink, fontFamily: font.regular, fontSize: 16, minHeight: 40 }} />
    </View>
  );
}

/** Scrollable pill chips under a header; the chosen one is ink-filled (Projects artboard). */
export function FilterChips<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seg}
      accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[styles.segItem, { borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : colors.surface }]}>
            <AppText style={{ fontSize: 14, lineHeight: 18, fontFamily: font.semibold, color: on ? colors.canvas : colors.ink }}>{o.label}</AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Pick one option from a short list (role, payment mode). */
export function OptionRow<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly T[]; value: T; onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{label}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = o === value;
          return (
            <Pressable key={o} onPress={() => onChange(o)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[styles.opt, { borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : colors.surface }]}>
              <AppText style={{ fontSize: 14, lineHeight: 18, fontFamily: font.semibold, color: on ? colors.canvas : colors.ink }}>{o}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16, bottom: 16, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.control, paddingHorizontal: 12 },
  seg: { gap: 8, paddingHorizontal: 16 },
  segItem: { minHeight: 34, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1, justifyContent: 'center' },
  opt: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1, justifyContent: 'center' },
});

/** Equal-width segmented control (iOS style): a few top-level sections of one screen. */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label}
      style={{ flexDirection: 'row', marginHorizontal: 16, padding: 3, borderRadius: radius.control, backgroundColor: colors.wash2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control - 3,
              backgroundColor: on ? colors.surface : 'transparent', boxShadow: on ? colors.shadow : undefined }}>
            <AppText numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, fontFamily: on ? font.semibold : font.medium, color: on ? colors.ink : colors.ink2 }}>{o.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
