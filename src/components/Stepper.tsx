import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from './AppText';

const n2 = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** One number with − and +, in a labelled row (Calculators artboard). Kept within min and max. */
export function Stepper({ label, value, step, onChange, format = n2, min = step, max = Infinity, last }: {
  label: string; value: number; step: number; onChange: (v: number) => void; format?: (n: number) => string;
  min?: number; max?: number; last?: boolean;
}) {
  const { colors } = useTheme();
  const set = (v: number) => onChange(Math.min(max, Math.max(min, +v.toFixed(2))));
  return (
    <View style={[styles.field, { borderBottomColor: colors.line, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth }]}>
      <AppText style={{ fontSize: 16, flex: 1 }}>{label}</AppText>
      <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(e.nativeEvent.actionName === 'increment' ? value + step : value - step)}>
        <Pressable accessibilityLabel={`Less ${label}`} onPress={() => set(value - step)} style={[styles.stepBtn, { backgroundColor: colors.wash2 }]}>
          <AppText style={{ fontSize: 20, lineHeight: 24 }}>−</AppText>
        </Pressable>
        <AppText numeric style={{ minWidth: 64, textAlign: 'center', fontSize: 18, fontFamily: font.bold }}>{format(value)}</AppText>
        <Pressable accessibilityLabel={`More ${label}`} onPress={() => set(value + step)} style={[styles.stepBtn, { backgroundColor: colors.wash2 }]}>
          <AppText style={{ fontSize: 20, lineHeight: 24 }}>+</AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
