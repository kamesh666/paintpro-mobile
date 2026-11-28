import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius, touch } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Floating + button (canvas `.fab`), sits above the tab bar. */
export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.fab, { backgroundColor: colors.acc, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name="plus" size={24} color={colors.onAcc} strokeWidth={2.2} />
    </Pressable>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.line2 }]}>
      <Icon name="search" size={18} color={colors.ink3} strokeWidth={2} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.ink3}
        accessibilityLabel={placeholder} autoCorrect={false} clearButtonMode="while-editing" maxFontSizeMultiplier={1.3}
        style={{ flex: 1, color: colors.ink, fontFamily: font.regular, fontSize: 15, minHeight: touch }} />
    </View>
  );
}

/** Scrollable filter chips under a header (canvas `.seg`). */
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
            style={[styles.segItem, on && { backgroundColor: colors.accWash }]}>
            <AppText style={{ fontSize: 14, fontFamily: on ? font.semibold : font.regular, color: on ? colors.accWashInk : colors.ink2 }}>{o.label}</AppText>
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
              style={[styles.opt, { borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : colors.surface }]}>
              <AppText style={{ fontSize: 14, fontFamily: font.medium, color: on ? colors.onAcc : colors.ink }}>{o}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16, bottom: 16, width: 56, height: 56, borderRadius: radius.sheet, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 12 },
  seg: { gap: 4, paddingHorizontal: 16 },
  segItem: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.control, justifyContent: 'center' },
  opt: { minHeight: 40, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center' },
});
