import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Avatar } from '@/components/Surfaces';
import { moduleGroups } from '@/features/more/modules';

/** More — the "More" artboard: business card on top, then coloured tiles three to a row. */
export default function MoreScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const ws = useWorkspace();
  const name = ws.org?.name ?? ws.displayName;

  return (
    <Screen contentGap={20}>
      <ScreenHeader title="More" />
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, settings and team`} onPress={() => router.push('/more/settings')}
        style={({ pressed }) => [styles.profile, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
        <Avatar label={initials(name)} size={56} accent />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="title3" numberOfLines={1} style={{ fontSize: 18, fontFamily: font.bold }}>{name}</AppText>
          <AppText variant="caption">{ws.role} · Settings and team</AppText>
        </View>
        <Icon name="chevronRight" size={16} color={colors.ink3} strokeWidth={2.2} />
      </Pressable>

      {moduleGroups.map((g) => {
        const tiles = g.tiles.filter((t) => !t.needs || can(t.needs));
        if (tiles.length === 0) return null;
        return (
          <View key={g.name} style={{ gap: 10 }}>
            <AppText variant="section" tone="ink3" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>{g.name}</AppText>
            <View style={styles.grid}>
              {tiles.map((t) => (
                <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={t.label}
                  onPress={() => (t.route ? router.push(t.route) : router.push({ pathname: '/more/[module]', params: { module: t.key } }))}
                  style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
                  <View style={[styles.tico, { backgroundColor: t.color }]}>
                    <Icon name={t.icon} size={22} color="#FFFFFF" strokeWidth={2} />
                  </View>
                  <AppText variant="label" numberOfLines={2} style={{ textAlign: 'center', lineHeight: 16 }}>{t.label}</AppText>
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
  profile: { marginHorizontal: 16, padding: 16, borderRadius: radius.card, flexDirection: 'row', alignItems: 'center', gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
  tile: { width: '31%', flexGrow: 1, maxWidth: '32.5%', minHeight: 100, borderRadius: radius.tile, paddingVertical: 14, paddingHorizontal: 8, gap: 8, alignItems: 'center' },
  tico: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
