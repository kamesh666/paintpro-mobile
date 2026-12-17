import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import type { AppAlert } from '@/features/notifications/alerts';

/** On Today (contractor): attendance marked away from a site, so it isn't missed in the bell. */
export function AwayCard({ alerts }: { alerts: AppAlert[] }) {
  const { colors } = useTheme();
  const away = alerts.filter((a) => a.kind === 'location');
  if (away.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: colors.chipBadBg }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="pin" size={18} color={colors.chipBadFg} />
        <AppText style={{ fontFamily: font.semibold, color: colors.chipBadFg, flex: 1 }}>
          {away.length === 1 ? 'Attendance marked away from a site' : `${away.length} attendance marks away from sites`}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/more/checkins')}>
          <AppText style={{ fontFamily: font.semibold, color: colors.chipBadFg }}>See all</AppText>
        </Pressable>
      </View>
      {away.slice(0, 3).map((a) => (
        <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={`${a.title}. ${a.body}`} onPress={() => router.push(a.href)}
          style={({ pressed }) => [styles.row, { backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontFamily: font.semibold, fontSize: 14 }} numberOfLines={2}>{a.title}</AppText>
            <AppText variant="caption" numberOfLines={1}>{a.body.split('. Tap')[0]}</AppText>
          </View>
          <Icon name="chevronRight" size={14} color={colors.ink3} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, padding: 12, borderRadius: radius.card, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12 },
});
