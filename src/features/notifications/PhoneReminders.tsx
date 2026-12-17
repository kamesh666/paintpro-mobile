import { useEffect, useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Surfaces';
import { getPermission, requestPermission, useReminderPrefs, type PermissionState } from './reminders';
import type { ReminderPrefs } from './reminderPlan';

/** Phone reminder settings, at the bottom of the Notifications screen. Off until the user turns them on. */
export function PhoneReminders() {
  const { colors } = useTheme();
  const { can } = useRole();
  const [prefs, update] = useReminderPrefs();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  useEffect(() => { getPermission().then(setPerm).catch(() => setPerm('undetermined')); }, []);

  const turnOn = async () => {
    const p = await requestPermission().catch(() => 'denied' as const);
    setPerm(p);
    if (p === 'granted') update({ enabled: true });
  };

  const row = (key: keyof Omit<ReminderPrefs, 'enabled'>, title: string, when: string) => (
    <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.rowLine }}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyMedium">{title}</AppText>
        <AppText variant="caption">{when}</AppText>
      </View>
      <Switch value={prefs[key]} onValueChange={(v) => update({ [key]: v })} accessibilityLabel={title}
        trackColor={{ true: colors.acc, false: colors.line2 }} />
    </View>
  );

  const on = prefs.enabled && perm === 'granted';
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 20 }}>Phone reminders</AppText>
      <Card padded style={{ gap: 4 }}>
        {perm === 'unavailable' ? (
          <AppText variant="caption">This version of the app can’t send phone reminders. Install the latest version of PaintPro to turn them on.</AppText>
        ) : perm === 'denied' ? (
          <>
            <AppText variant="caption">Notifications are turned off for PaintPro in your phone settings.</AppText>
            <Button title="Open phone settings" variant="secondary" compact onPress={() => Linking.openSettings()} />
          </>
        ) : !on ? (
          <>
            <AppText variant="caption">Get a reminder to mark attendance, a summary each evening{can('payroll.view') ? ' and a weekly pay reminder' : ''}, even when the app is closed.</AppText>
            <Button title="Turn on reminders" icon="bell" compact onPress={turnOn} style={{ marginTop: 6 }} />
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 }}>
              <AppText variant="bodyMedium" style={{ flex: 1 }}>Reminders on</AppText>
              <Switch value onValueChange={() => update({ enabled: false })} accessibilityLabel="Phone reminders" trackColor={{ true: colors.acc, false: colors.line2 }} />
            </View>
            {row('attendance', 'Mark attendance', 'Mon–Sat, 11 AM, if a site isn’t marked')}
            {row('summary', 'End-of-day summary', 'Mon–Sat, 7 PM: workers, shifts and wages')}
            {can('payroll.view') ? row('pay', 'Weekly pay', 'Saturday 6 PM, and Monday 9 AM for last week') : null}
            <AppText variant="caption" style={{ paddingTop: 6 }}>Uses the figures from the last time the app synced.</AppText>
          </>
        )}
      </Card>
    </View>
  );
}
