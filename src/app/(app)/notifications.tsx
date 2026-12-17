import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Icon, type IconName } from '@/components/Icon';
import { Card, EmptyState } from '@/components/Surfaces';
import { useAlerts } from '@/features/notifications/useAlerts';
import { PhoneReminders } from '@/features/notifications/PhoneReminders';
import type { AlertKind } from '@/features/notifications/alerts';
import { ListSkeleton } from '@/components/Skeleton';

const ICON: Record<AlertKind, IconName> = { attendance: 'attendance', summary: 'today', pay: 'pay', arrears: 'pay', budget: 'sites', sync: 'refresh', location: 'pin' };

/** Notifications — opened from the bell on Today. Opening it marks everything read. */
export default function NotificationsScreen() {
  const { colors } = useTheme();
  const { alerts, isRead, markAllRead, ready } = useAlerts();
  // Show what was new when the screen opened, then mark it read.
  const [freshIds] = useState(() => new Set(alerts.filter((a) => !isRead(a.id)).map((a) => a.id)));
  useEffect(() => { if (ready) markAllRead(); }, [ready, markAllRead]);
  const tone = { warn: [colors.chipWarnBg, colors.chipWarnFg], bad: [colors.chipBadBg, colors.chipBadFg], acc: [colors.chipAccBg, colors.chipAccFg], ok: [colors.chipOkBg, colors.chipOkFg] } as const;

  return (
    <Screen contentGap={14}>
      <ScreenHeader back="Today" onBack={() => router.navigate('/today')} title="Notifications" />
      {!ready ? <ListSkeleton /> : alerts.length === 0 ? (
        <EmptyState title="All clear" body="Attendance, today’s shifts, weekly pay, budgets and sync problems show up here." />
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {alerts.map((a, i) => {
            const [bg, fg] = tone[a.tone];
            return (
              <Pressable key={a.id} onPress={() => router.navigate(a.href)} accessibilityRole="link"
                accessibilityLabel={`${freshIds.has(a.id) ? 'New. ' : ''}${a.title}. ${a.body}`}
                style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.rowLine }, pressed && { backgroundColor: colors.wash }]}>
                <View style={[styles.ico, { backgroundColor: bg }]}><Icon name={ICON[a.kind]} size={20} color={fg} strokeWidth={2} /></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="bodyMedium">{a.title}</AppText>
                  {a.body ? <AppText variant="caption">{a.body}</AppText> : null}
                </View>
                {freshIds.has(a.id) ? <View style={[styles.dot, { backgroundColor: colors.acc }]} /> : null}
                <Icon name="chevronRight" size={16} color={colors.ink3} />
              </Pressable>
            );
          })}
        </Card>
      )}
      <PhoneReminders />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  ico: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
