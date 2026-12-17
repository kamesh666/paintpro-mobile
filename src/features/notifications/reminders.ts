import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { notifications, notificationsAvailable } from './native';
import Storage from '@/data/kvStore';
import { DEFAULT_PREFS, type PlannedReminder, type ReminderPrefs } from './reminderPlan';

const CHANNEL = 'reminders';

export { notificationsAvailable };

// Show reminders while the app is open too.
notifications()?.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Throws when this build has no notification support; callers already catch. */
function N() {
  const n = notifications();
  if (!n) throw new Error('This version of the app can’t send reminders. Install the latest build.');
  return n;
}

/** Android shows no permission prompt until a channel exists, so make it first. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  const Notifications = N();
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders', description: 'Attendance, end-of-day summary and weekly pay',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export async function getPermission(): Promise<PermissionState> {
  if (!notificationsAvailable) return 'unavailable';
  const p = await N().getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<PermissionState> {
  if (!notificationsAvailable) return 'unavailable';
  await ensureChannel();
  const p = await N().requestPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Replace every scheduled reminder with this plan. The app only schedules reminders, so clearing all is safe. */
export async function applyPlan(plan: PlannedReminder[]) {
  const Notifications = notifications();
  if (!Notifications) return;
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
