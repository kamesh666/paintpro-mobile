// Opens the key-value store synchronously before anything else uses it (see src/data/kvStore.ts).
import '@/data/kvStore';
import { useEffect, type ReactNode } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ToastProvider } from '@/components/Toast';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { keepOnPhone, queryClient, queryPersister } from '@/data/queryClient';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { SyncProvider } from '@/data/SyncProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function SyncGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return <SyncProvider enabled={status === 'ready'}>{children}</SyncProvider>;
}

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { status } = useAuth();
  const { colors, isDark } = useTheme();
  const ready = fontsReady && status !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsSetup'}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsMfa'}>
          <Stack.Screen name="verify" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'setPassword'}>
          <Stack.Screen name="set-password" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister: queryPersister, maxAge: 7 * 24 * 60 * 60 * 1000, dehydrateOptions: { shouldDehydrateQuery: keepOnPhone } }}>
          <AuthProvider>
            <SyncGate>
              <ToastProvider>
                {/* If the fonts fail to load, carry on with the system font rather than a blank screen. */}
                <RootNavigator fontsReady={fontsLoaded || Boolean(fontError)} />
              </ToastProvider>
            </SyncGate>
          </AuthProvider>
        </PersistQueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
