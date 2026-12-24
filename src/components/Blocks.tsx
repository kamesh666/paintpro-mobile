import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import type { ChipTone } from './Surfaces';

/**
 * Building blocks of the Airtel-style redesign (see the "PaintPro mobile redesign" canvas):
 * a scrolling row of 64 dp tiles, a hero card on a tinted band, pill rows with a round icon,
 * three-across stat cards and an outlined pill action for headers.
 */

export type Tile = { key: string; label: string; icon: IconName; badge?: string };

/** Sideways row of rounded tiles with a label under each; the chosen one is white with a short blue underline. */
export function TileRow({ tiles, value, onPress, label }: {
  tiles: Tile[]; value?: string; onPress: (key: string) => void; label: string;
}) {
  const { colors } = useTheme();
  const picker = value !== undefined;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}
      accessibilityRole={picker ? 'tablist' : undefined} accessibilityLabel={label}>
      {tiles.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onPress(t.key)} accessibilityRole={picker ? 'tab' : 'button'}
            accessibilityState={picker ? { selected: on } : undefined} accessibilityLabel={t.badge ? `${t.label}, ${t.badge}` : t.label}
            style={({ pressed }) => [styles.tileWrap, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
            <View style={[styles.tile, on
              ? { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.ink }
              : { backgroundColor: colors.tile }]}>
              <Icon name={t.icon} size={28} color={on ? colors.acc : colors.ink} strokeWidth={1.8} />
              {t.badge ? (
                <View style={[styles.tileBadge, { backgroundColor: colors.cta }]}>
                  <AppText style={{ color: colors.onCta, fontSize: 11, lineHeight: 14, fontFamily: font.bold }}>{t.badge}</AppText>
                </View>
              ) : null}
            </View>
            <AppText numberOfLines={1} maxFontSizeMultiplier={1.2}
              style={{ fontSize: 12, lineHeight: 15, fontFamily: on ? font.semibold : font.medium, color: colors.ink, textAlign: 'center' }}>
              {t.label}
            </AppText>
            <View style={[styles.underline, { backgroundColor: on ? colors.acc : 'transparent' }]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One big card on a light blue band: spaced capital kicker, 22 title, a line under it, then actions. */
export function HeroCard({ kicker, title, body, children }: { kicker?: string; title: string; body?: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.band, { backgroundColor: colors.accWash }]}>
      <View style={[styles.hero, { backgroundColor: colors.surface }]}>
        {kicker ? <AppText variant="section" style={{ color: colors.accWashInk }} numberOfLines={1}>{kicker}</AppText> : null}
        <AppText variant="title" accessibilityRole="header" numberOfLines={2}>{title}</AppText>
        {body ? <AppText variant="body" tone="ink2">{body}</AppText> : null}
        {children ? <View style={{ gap: 10, paddingTop: 6 }}>{children}</View> : null}
      </View>
    </View>
  );
}

/** Dark pill button: the one main action on a hero or at the bottom of a screen. */
export function PillButton({ title, onPress, icon, outline, disabled, flex }: {
  title: string; onPress?: () => void; icon?: IconName; outline?: boolean; disabled?: boolean; flex?: boolean;
}) {
  const { colors } = useTheme();
  const fg = outline ? colors.ink : colors.onCta;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [styles.pill, flex && { flex: 1 }, outline
        ? { borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.surface }
        : { backgroundColor: colors.cta }, { opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed && !disabled ? 0.97 : 1 }] }]}>
      {icon ? <Icon name={icon} size={18} color={fg} strokeWidth={2.2} /> : null}
      <AppText numberOfLines={1} style={{ color: fg, fontSize: 15, lineHeight: 20, fontFamily: font.bold }}>{title}</AppText>
    </Pressable>
  );
}

/** Outlined pill in a screen header (Airtel's "Scan QR"; ours: + New). */
export function PillAction({ label, icon = 'plus', onPress, accessibilityLabel }: {
  label: string; icon?: IconName; onPress: () => void; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.action, { borderColor: colors.ink, backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
      <Icon name={icon} size={16} color={colors.ink} strokeWidth={2.4} />
      <AppText style={{ fontSize: 14, lineHeight: 18, fontFamily: font.semibold, color: colors.ink }}>{label}</AppText>
    </Pressable>
  );
}

/** Round icon on a tinted circle, used at the left of pill rows. */
export function RoundIcon({ icon, tone = 'acc', size = 44, label }: { icon: IconName; tone?: ChipTone; size?: number; label?: string }) {
  const { colors: c } = useTheme();
  const map = {
    ok: [c.chipOkBg, c.chipOkFg], warn: [c.chipWarnBg, c.chipWarnFg], bad: [c.chipBadBg, c.chipBadFg],
    acc: [c.chipAccBg, c.chipAccFg], mute: [c.chipMuteBg, c.chipMuteFg],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden={!label} accessibilityLabel={label}>
      <Icon name={icon} size={Math.round(size / 2)} color={fg} strokeWidth={2} />
    </View>
  );
}

/** Pill-shaped white row: something round on the left, a title and a line under it, something on the right. */
export function PillRow({ title, subtitle, subtitleTone, left, right, onPress, chevron = !!onPress, accessibilityLabel }: {
  title: string; subtitle?: string; subtitleTone?: 'ink3' | 'warn' | 'bad' | 'ok' | 'acc';
  left?: ReactNode; right?: ReactNode; onPress?: () => void; chevron?: boolean; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="bodyMedium" numberOfLines={1} style={{ fontSize: 16, lineHeight: 21 }}>{title}</AppText>
        {subtitle ? <AppText variant="caption" tone={subtitleTone ?? 'ink3'} numberOfLines={2}>{subtitle}</AppText> : null}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={16} color={colors.ink3} strokeWidth={2.2} /> : null}
    </>
  );
  const style = [styles.prow, { backgroundColor: colors.surface, boxShadow: colors.shadow }, !left && { paddingLeft: 18 }];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}. ${subtitle}` : title)} onPress={onPress}
      style={({ pressed }) => [...style, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      {body}
    </Pressable>
  );
}

/** A column of pill rows with the gap from the designs. */
export function PillList({ children }: { children: ReactNode }) {
  return <View style={{ gap: 10, paddingHorizontal: 16 }}>{children}</View>;
}

/** Small white cards, three across: a bold figure and a short label under it. */
export function StatRow({ stats }: { stats: { label: string; value: string; tone?: 'ink' | 'warn' | 'bad' | 'ok'; onPress?: () => void }[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stats}>
      {stats.map((s) => {
        const inner = (
          <>
            <AppText numeric numberOfLines={1} adjustsFontSizeToFit tone={s.tone ?? 'ink'} style={{ fontSize: 18, lineHeight: 24, fontFamily: font.bold }}>{s.value}</AppText>
            <AppText variant="caption" tone="ink2" numberOfLines={2} style={{ fontSize: 12, lineHeight: 16 }}>{s.label}</AppText>
          </>
        );
        const st = [styles.stat, { backgroundColor: colors.surface, boxShadow: colors.shadow }];
        return s.onPress ? (
          <Pressable key={s.label} accessibilityRole="button" accessibilityLabel={`${s.label}: ${s.value}`} onPress={s.onPress} style={st}>{inner}</Pressable>
        ) : (
          <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}`} style={st}>{inner}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { gap: 12, paddingHorizontal: 16, paddingTop: 4 },
  tileWrap: { width: 68, alignItems: 'center', gap: 6 },
  tile: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tileBadge: { position: 'absolute', top: -4, right: -6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  underline: { width: 22, height: 3, borderRadius: 2 },
  band: { paddingHorizontal: 16, paddingVertical: 16 },
  hero: { borderRadius: 20, padding: 18, gap: 6 },
  pill: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  action: { height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  prow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 999, paddingVertical: 8, paddingLeft: 8, paddingRight: 16 },
  stats: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  stat: { flex: 1, borderRadius: 16, padding: 12, gap: 2 },
});
