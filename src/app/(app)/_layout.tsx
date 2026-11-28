import { Tabs } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { TabBar } from '@/components/TabBar';
import { useTheme } from '@/theme/ThemeProvider';

export const unstable_settings = { initialRouteName: 'today' };

/**
 * Five bottom tabs (guide §10). Supervisors can't see payroll, so Pay is
 * swapped for Crew.
 */
export default function AppTabs() {
  const { can } = useRole();
  const { colors } = useTheme();
  const showPay = can('payroll.view');

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}
    >
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Screen name="attendance" options={{ title: 'Attendance' }} />
      <Tabs.Screen name="sites" options={{ title: 'Sites' }} />
      <Tabs.Screen name="pay" options={{ title: 'Pay', href: showPay ? undefined : null }} />
      <Tabs.Screen name="crew" options={{ title: 'Crew', href: showPay ? null : undefined }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
