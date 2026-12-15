import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Storage from '@/data/kvStore';
import { DEFAULT_PREFS, type PlannedReminder, type ReminderPrefs } from './reminderPlan';

const CHANNEL = 'reminders';

// Show reminders while the app is open too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Android shows no permission prompt until a channel exists, so make it first. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders', description: 'Attendance, end-of-day summary and weekly pay',
    // Exported through nested `export *` that the import plugin can't follow.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getPermission(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<PermissionState> {
  await ensureChannel();
  const p = await Notifications.requestPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Replace every scheduled reminder with this plan. The app only schedules reminders, so clearing all is safe. */
export async function applyPlan(plan: PlannedReminder[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (plan.length === 0) return;
  await ensureChannel();
  for (const r of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: r.body, data: { url: r.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
    });
  }
}

// --- Settings, kept on this phone ---
const KEY = 'paintpro.reminders.v1';
let prefs: ReminderPrefs | null = null;
const listeners = new Set<(p: ReminderPrefs) => void>();
function readPrefs(): ReminderPrefs {
  if (prefs) return prefs;
  try { prefs = { ...DEFAULT_PREFS, ...(JSON.parse(Storage.getItemSync(KEY) ?? '{}') as Partial<ReminderPrefs>) }; } catch { prefs = DEFAULT_PREFS; }
  return prefs!;
}

export function useReminderPrefs() {
  const [p, setP] = useState<ReminderPrefs>(readPrefs);
  useEffect(() => { listeners.add(setP); return () => { listeners.delete(setP); }; }, []);
  const update = useCallback((patch: Partial<ReminderPrefs>) => {
    prefs = { ...readPrefs(), ...patch };
    Storage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
    listeners.forEach((l) => l(prefs!));
  }, []);
  return [p, update] as const;
}

/** The app's own routes only: a notification can't send the app somewhere else. */
export const safeUrl = (u: unknown): string | null => (typeof u === 'string' && /^\/[a-z0-9/_-]*$/i.test(u) ? u : null);
