import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

export default function PayLayout() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />;
}
