import { useEffect, useMemo } from 'react';
import { router, type Href } from 'expo-router';
import { notifications } from './native';
import { useAlertInput, useNow } from './useAlerts';
import { planReminders } from './reminderPlan';
import { applyPlan, getPermission, safeUrl, useReminderPrefs } from './reminders';

const Notifications = notifications();

/**
 * Mounted once inside the signed-in app. Keeps the next 7 days of phone reminders in step with
 * the data, and opens the right screen when a reminder is tapped (also when it started the app).
 */
export function ReminderScheduler() {
  const now = useNow(15 * 60_000);
  const { ready, input } = useAlertInput(now);
  const [prefs] = useReminderPrefs();
  const plan = useMemo(() => (ready ? planReminders(input, prefs) : null),
    // input is rebuilt every render; these are the values it is made of.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, prefs, now, input.sites, input.attendance, input.seesMoney, input.thisWeek]);
  // Re-plan only when the wording or times change, not on every render.
  const signature = plan ? plan.map((r) => `${r.id}|${r.at.getTime()}|${r.title}|${r.body}`).join('\n') : null;

  useEffect(() => {
    if (signature === null || !plan) return;
    const t = setTimeout(async () => {
      try {
        if (plan.length && (await getPermission()) !== 'granted') return;
        await applyPlan(plan);
      } catch { /* reminders are a convenience: never break the app over them */ }
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return Notifications ? <OpenTapped /> : null;
}


/** Opens the screen a tapped reminder points to. Only mounted when the build has notifications. */
function OpenTapped() {
  const N = Notifications!;
  const last = N.useLastNotificationResponse();
  useEffect(() => {
    if (!last || last.actionIdentifier !== N.DEFAULT_ACTION_IDENTIFIER) return;
    const url = safeUrl(last.notification.request.content.data?.url);
    if (url) router.push(url as Href);
    N.clearLastNotificationResponseAsync().catch(() => {});
  }, [last, N]);
  return null;
}
