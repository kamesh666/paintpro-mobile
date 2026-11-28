import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { moduleGroups } from '@/features/more/modules';

/** More — the grouped tile grid from the "More" artboard. */
export default function MoreScreen() {
  const { colors } = useTheme();
  const { can } = useRole();

  return (
    <Screen contentGap={18}>
      <ScreenHeader
        title="More"
        right={
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/more/settings')}
            style={[styles.ib, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Icon name="settings" size={18} color={colors.ink2} />
          </Pressable>
        }
      />
      {moduleGroups.map((g) => {
        const tiles = g.tiles.filter((t) => !t.needs || can(t.needs));
        if (tiles.length === 0) return null;
        return (
          <View key={g.name} style={{ gap: 8 }}>
            <View style={styles.secRow}>
              <View style={[styles.swatch, { backgroundColor: g.chip }]} />
              <AppText variant="section" accessibilityRole="header">{g.name}</AppText>
            </View>
            <View style={styles.grid}>
              {tiles.map((t) => (
                <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={t.label}
                  onPress={() => (t.route ? router.push(t.route) : router.push({ pathname: '/more/[module]', params: { module: t.key } }))}
                  style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? colors.wash : colors.surface, borderColor: colors.line }]}>
                  <View style={[styles.tico, { backgroundColor: g.chip }]}>
                    <Icon name={t.icon} size={18} color="#FFFFFF" strokeWidth={2} />
                  </View>
                  <AppText variant="bodyMedium" style={{ fontSize: 14, lineHeight: 18 }}>{t.label}</AppText>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ib: { width: 36, height: 36, borderWidth: 1, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
  tile: { width: '31%', flexGrow: 1, maxWidth: '32.5%', minHeight: 84, borderWidth: 1, borderRadius: radius.card, padding: 12, gap: 8 },
  tico: { width: 32, height: 32, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
