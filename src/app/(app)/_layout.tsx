import { Tabs } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { TabBar } from '@/components/TabBar';
import { useTheme } from '@/theme/ThemeProvider';
import { ReminderScheduler } from '@/features/notifications/ReminderScheduler';
import { useUploadPhoneReports } from '@/data/repositories/dailyReportRepos';

/** Sends daily reports that were saved only on this phone, once the table exists. Renders nothing. */
function PhoneReportUpload() {
  useUploadPhoneReports();
  return null;
}

// Today is the home tab: the app opens on it and Android back returns to it.
export const unstable_settings = { anchor: 'today' };

/**
 * Five bottom tabs, ordered as on the Mobile app artboards: Today · Projects ·
 * Attendance · Pay · More. Supervisors can't see payroll, so Pay is swapped for Crew.
 */
export default function AppTabs() {
  const { can } = useRole();
  const { colors } = useTheme();
  const showPay = can('payroll.view');

  return (
    <>
    <ReminderScheduler />
    <PhoneReportUpload />
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}
    >
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Screen name="sites" options={{ title: 'Projects' }} />
      <Tabs.Screen name="attendance" options={{ title: 'Attendance' }} />
      <Tabs.Screen name="pay" options={{ title: 'Pay', href: showPay ? undefined : null }} />
      <Tabs.Screen name="crew" options={{ title: 'Crew', href: showPay ? null : undefined }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
      {/* Opened from the bell on Today; not a tab. */}
      <Tabs.Screen name="notifications" options={{ title: 'Notifications', href: null }} />
      {/* Opened from the search bar on Today; not a tab. */}
      <Tabs.Screen name="search" options={{ title: 'Search', href: null }} />
    </Tabs>
    </>
  );
}
