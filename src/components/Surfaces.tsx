import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { gradient, radius, touch } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** White card, radius 20, soft shadow (canvas `.card`). */
export function Card({ children, style, padded }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, boxShadow: colors.shadow }, padded && styles.pad, style]}>
      {children}
    </View>
  );
}

/** Rows grouped in one rounded card with hairlines between them. */
export function ListGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.list, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
      {items.map((child, i) => (
        <View key={child.key ?? i} style={i < items.length - 1 ? { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.rowLine } : null}>
          {child}
        </View>
      ))}
    </View>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  /** Extra line under the subtitle. */
  below?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  titleTone?: 'ink' | 'acc' | 'bad';
  accessibilityLabel?: string;
};

export function ListRow({ title, subtitle, below, left, right, onPress, chevron, titleTone = 'ink', accessibilityLabel }: RowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {left}
      <View style={styles.grow}>
        <AppText variant="bodyMedium" tone={titleTone} numberOfLines={1}>{title}</AppText>
        {subtitle ? <AppText variant="caption" numberOfLines={2}>{subtitle}</AppText> : null}
        {below}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={16} color={colors.ink3} strokeWidth={2.2} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.wash }]}>
      {content}
    </Pressable>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <AppText variant="section" accessibilityRole="header">{title}</AppText>
      {action ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={12}>
          <AppText variant="bodyMedium" tone="acc">{action}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export type ChipTone = 'ok' | 'warn' | 'bad' | 'acc' | 'mute';

export function Chip({ label, tone = 'mute' }: { label: string; tone?: ChipTone }) {
  const { colors: c } = useTheme();
  const map = {
    ok: [c.chipOkBg, c.chipOkFg], warn: [c.chipWarnBg, c.chipWarnFg], bad: [c.chipBadBg, c.chipBadFg],
    acc: [c.chipAccBg, c.chipAccFg], mute: [c.chipMuteBg, c.chipMuteFg],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <AppText variant="small" style={{ color: fg }}>{label}</AppText>
    </View>
  );
}

/** Round initials. `accent` = the business avatar on the warm gradient from the designs. */
export function Avatar({ label, size = 36, accent }: { label: string; size?: number; accent?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: accent ? '#FF6A2C' : colors.wash2, backgroundImage: accent ? gradient.sunset : undefined }} accessibilityElementsHidden>
      <AppText variant="small" style={{ fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.44), color: accent ? '#FFFFFF' : colors.ink2 }}>{label}</AppText>
    </View>
  );
}

/** 2-column grid of KPI cards (Today artboard). */
export function FigureGrid({ figures }: { figures: { label: string; value: string; unit?: string; tone?: 'ink' | 'warn' | 'bad' | 'ok' }[] }) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={styles.figs}>
        {figures.map((f, i) => (
          <View key={f.label} accessible accessibilityLabel={`${f.label}: ${f.value}${f.unit ? ' ' + f.unit : ''}`}
            style={[styles.fig, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
            <AppText variant="label" tone="ink3">{f.label}</AppText>
            <AppText variant="figure" tone={f.tone ?? 'ink'} numeric>
              {f.value}
              {f.unit ? <AppText variant="caption" style={{ fontSize: 13 }}> {f.unit}</AppText> : null}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <AppText variant="title2" style={{ textAlign: 'center' }}>{title}</AppText>
      {body ? <AppText variant="caption" style={{ textAlign: 'center', fontSize: 14, lineHeight: 20 }}>{body}</AppText> : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, marginHorizontal: 16 },
  pad: { padding: 16 },
  list: { borderRadius: radius.card, marginHorizontal: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, minHeight: 56 },
  grow: { flex: 1, minWidth: 0 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, minHeight: 24, paddingTop: 4 },
  chip: { height: 22, paddingHorizontal: 9, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  figs: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  fig: { flexBasis: '46%', flexGrow: 1, padding: 16, gap: 6, borderRadius: radius.card },
  empty: { alignItems: 'center', gap: 8, paddingHorizontal: 32, paddingVertical: 48, minHeight: touch },
});
