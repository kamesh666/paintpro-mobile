import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { addDays, format, isAfter, isSameDay, startOfDay } from 'date-fns';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { SHIFT_OPTIONS, type Shift } from './register';

/** Mon–Sun day strip: white rounded day cards, the chosen day dark (redesign). Future days are disabled. */
export function DayStrip({ weekStart, selected, onSelect }: { weekStart: Date; selected: Date; onSelect: (d: Date) => void }) {
  const { colors } = useTheme();
  const today = startOfDay(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} accessibilityRole="tablist">
      {days.map((d) => {
        const on = isSameDay(d, selected);
        const future = isAfter(d, today);
        return (
          <Pressable key={d.toISOString()} disabled={future} onPress={() => onSelect(d)}
            accessibilityRole="tab" accessibilityState={{ selected: on, disabled: future }} accessibilityLabel={format(d, 'EEEE d MMMM')}
            style={[styles.day, { backgroundColor: on ? colors.cta : colors.surface, opacity: future ? 0.4 : 1, boxShadow: on ? undefined : colors.shadow }]}>
            <AppText style={{ fontSize: 12, lineHeight: 16, fontFamily: on ? font.semibold : font.medium, color: on ? colors.onCta : colors.ink3 }}>{format(d, 'EEE')}</AppText>
            <AppText numeric style={{ fontSize: 18, lineHeight: 23, fontFamily: font.bold, color: on ? colors.onCta : colors.ink }}>{format(d, 'd')}</AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Absent · ½ · 1 · 1½ · 2 (canvas `.shifts`), sharing the full row. value null = not marked yet, so none is chosen. */
export const ShiftChips = memo(function ShiftChips({ name, value, onChange }: { name: string; value: Shift | null; onChange: (s: Shift) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.shifts} accessibilityRole="radiogroup" accessibilityLabel={`Shifts for ${name}`}>
      {SHIFT_OPTIONS.map((o) => {
        const on = o.value === value;
        const absentOn = on && o.value === 0;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} hitSlop={{ top: 2, bottom: 2 }}
            accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${name} ${o.spoken}`}
            style={[styles.chip, {
              backgroundColor: absentOn ? colors.shiftOffBg : on ? colors.acc : colors.surface,
              borderColor: absentOn ? colors.shiftOffLine : on ? colors.acc : colors.line,
            }]}>
            <AppText numeric style={{ fontSize: 15, lineHeight: 20, fontFamily: font.semibold, color: absentOn ? colors.shiftOffFg : on ? colors.onAcc : colors.ink2 }}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  strip: { gap: 8, paddingHorizontal: 16 },
  day: { width: 48, height: 62, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  shifts: { flexDirection: 'row', gap: 6 },
  chip: { flex: 1, height: 44, borderRadius: radius.chip, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
