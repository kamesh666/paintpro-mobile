import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Avatar, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { moduleGroups, type ModuleTile } from '@/features/more/modules';
import { MAX_PINS, favourites, useFavourites } from '@/features/more/favourites';

/**
 * More — the "More" artboard: business card on top, your pinned (or most used) tools, then
 * coloured tiles three to a row. Long-press a tile to pin or unpin it.
 */
export default function MoreScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const ws = useWorkspace();
  const toast = useToast();
  const fav = useFavourites();
  const [editing, setEditing] = useState(false);
  const name = ws.org?.name ?? ws.displayName;
  const usable = moduleGroups.flatMap((g) => g.tiles).filter((t) => !t.needs || can(t.needs));
  const byKey = new Map<string, ModuleTile>(usable.map((t) => [t.key, t]));
  const top = favourites(fav.state, usable.map((t) => t.key));
  const topTiles = top.keys.map((k) => byKey.get(k)!).filter(Boolean);

  const open = (t: ModuleTile) => {
    fav.opened(t.key);
    if (t.route) router.push(t.route); else router.push({ pathname: '/more/[module]', params: { module: t.key } });
  };
  const pin = (t: ModuleTile) => {
    Haptics.selectionAsync().catch(() => {});
    const before = fav.state.pins;
    const was = before.includes(t.key);
    fav.toggle(t.key);
    toast.ok(was ? `${t.label} unpinned` : `${t.label} pinned to the top`, {
      body: !was && before.length >= MAX_PINS ? `Up to ${MAX_PINS}: ${byKey.get(before[0])?.label ?? 'the oldest'} came off.` : undefined,
      undo: () => fav.setPins(before),
    });
  };
  const tile = (t: ModuleTile, compact = false) => (
    <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={t.label}
      accessibilityHint={fav.state.pins.includes(t.key) ? 'Long-press to unpin' : 'Long-press to pin to the top'}
      onPress={() => open(t)} onLongPress={() => pin(t)} delayLongPress={350}
      style={({ pressed }) => [compact ? styles.ptile : styles.tile, { backgroundColor: colors.surface, boxShadow: colors.shadow, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
      <View style={[styles.tico, compact && styles.ptico, { backgroundColor: t.color }]}>
        <Icon name={t.icon} size={compact ? 20 : 22} color="#FFFFFF" strokeWidth={2} />
      </View>
      <AppText variant="label" numberOfLines={2} style={{ textAlign: 'center', lineHeight: 16, fontSize: compact ? 12 : undefined }}>{t.label}</AppText>
    </Pressable>
  );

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

      <View style={{ gap: 10 }}>
        <SectionTitle title={top.mode === 'used' ? 'Most used' : 'Pinned'} action="Edit" onAction={() => setEditing(true)} />
        {topTiles.length ? (
          <View style={styles.pinRow}>{topTiles.map((t) => tile(t, true))}</View>
        ) : (
          <AppText variant="caption" style={{ paddingHorizontal: 20 }}>Long-press any tool below to pin it here, or tap Edit. Up to {MAX_PINS}.</AppText>
        )}
      </View>

      {moduleGroups.map((g) => {
        const tiles = g.tiles.filter((t) => !t.needs || can(t.needs));
        if (tiles.length === 0) return null;
        return (
          <View key={g.name} style={{ gap: 10 }}>
            <AppText variant="section" tone="ink3" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>{g.name}</AppText>
            <View style={styles.grid}>
              {tiles.map((t) => tile(t))}
            </View>
          </View>
        );
      })}

      <Sheet visible={editing} onClose={() => setEditing(false)} title="Pinned tools">
        <View style={{ gap: 10 }}>
          <AppText variant="caption">Pinned tools sit at the top of More. Up to {MAX_PINS}; pinning another takes off the oldest.</AppText>
          <ListGroup>
            {usable.map((t) => (
              <ListRow key={t.key} title={t.label}
                left={<View style={[styles.tico, styles.sico, { backgroundColor: t.color }]}><Icon name={t.icon} size={16} color="#FFFFFF" strokeWidth={2} /></View>}
                right={<Switch value={fav.state.pins.includes(t.key)} onValueChange={() => fav.toggle(t.key)} accessibilityLabel={`Pin ${t.label}`}
                  trackColor={{ true: colors.acc, false: colors.line2 }} />} />
            ))}
          </ListGroup>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { marginHorizontal: 16, padding: 16, borderRadius: radius.card, flexDirection: 'row', alignItems: 'center', gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
  tile: { width: '31%', flexGrow: 1, maxWidth: '32.5%', minHeight: 100, borderRadius: radius.tile, paddingVertical: 14, paddingHorizontal: 8, gap: 8, alignItems: 'center' },
  tico: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pinRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  ptile: { flex: 1, maxWidth: '24%', minHeight: 92, borderRadius: radius.tile, paddingVertical: 12, paddingHorizontal: 4, gap: 6, alignItems: 'center' },
  ptico: { width: 40, height: 40, borderRadius: 12 },
  sico: { width: 30, height: 30, borderRadius: 9 },
});
