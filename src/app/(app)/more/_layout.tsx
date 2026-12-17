import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

export default function MoreLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Screen name="business" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
