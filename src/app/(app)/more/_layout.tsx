import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

// The More menu always sits under its tools, even when a tool is opened from Today's tiles:
// Back from the tool returns to the menu, and tapping the More tab can get back to it.
export const unstable_settings = { initialRouteName: 'index' };

export default function MoreLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Screen name="business" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
