import { Pressable, StyleSheet, View } from 'react-native';
import { addDays, format, parseISO } from 'date-fns';
import { formatWeekLabel } from '@shared/utils/dateUtils';
import { useTheme } from '@/theme/ThemeProvider';
import { weekName } from '@/features/pay/takeBack';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** One tappable row per week, with its dates. */
export function WeekPicker({ label, weeks, value, today, onChange }: {
  label: string; weeks: string[]; value: string; today: string; onChange: (monday: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {weeks.map((w) => {
        const on = w === value;
        const name = weekName(w, today);
        const dates = formatWeekLabel(w, format(addDays(parseISO(w), 6), 'yyyy-MM-dd'));
        return (
          <Pressable key={w} onPress={() => onChange(w)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={name === dates ? dates : `${name}, ${dates}`}
            style={[styles.row, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.accWash : colors.surface }]}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyMedium">{name}</AppText>
              {name === dates ? null : <AppText variant="caption">{dates}</AppText>}
            </View>
            {on ? <Icon name="check" size={18} color={colors.acc} strokeWidth={3} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5 },
});
