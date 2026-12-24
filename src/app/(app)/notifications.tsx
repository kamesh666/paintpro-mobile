import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen, ScreenHeader } from '@/components/Chrome';
import type { IconName } from '@/components/Icon';
import { PillList, PillRow, RoundIcon } from '@/components/Blocks';
import { EmptyState } from '@/components/Surfaces';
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

  return (
    <Screen contentGap={14}>
      <ScreenHeader back="Today" onBack={() => router.navigate('/today')} title="Notifications" />
      {!ready ? <ListSkeleton /> : alerts.length === 0 ? (
        <EmptyState title="All clear" body="Attendance, today’s shifts, weekly pay, budgets and sync problems show up here." />
      ) : (
        <PillList>
          {alerts.map((a) => (
            <PillRow key={a.id} title={a.title} subtitle={a.body || undefined} onPress={() => router.navigate(a.href)}
              accessibilityLabel={`${freshIds.has(a.id) ? 'New. ' : ''}${a.title}. ${a.body}`}
              left={<RoundIcon icon={ICON[a.kind]} tone={a.tone} />}
              right={freshIds.has(a.id) ? <View style={[styles.dot, { backgroundColor: colors.acc }]} /> : undefined} />
          ))}
        </PillList>
      )}
      <PhoneReminders />
    </Screen>
  );
}

const styles = StyleSheet.create({
  dot: { width: 9, height: 9, borderRadius: 5 },
});
