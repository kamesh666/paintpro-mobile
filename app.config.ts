import type { ExpoConfig } from 'expo/config';
import { withGradleProperties, type ConfigPlugin } from 'expo/config-plugins';

type Variant = 'development' | 'preview' | 'production';
const variant = (process.env.APP_VARIANT ?? 'development') as Variant;

const bundleId: Record<Variant, string> = {
  development: 'com.paintpro.app.dev',
  preview: 'com.paintpro.app.preview',
  production: 'com.paintpro.app',
};

const config: ExpoConfig = {
  name: variant === 'production' ? 'PaintPro' : `PaintPro (${variant})`,
  slug: 'paintpro',
  scheme: 'paintpro',
  version: '0.1.3',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#E9EEF4',
  ios: {
    bundleIdentifier: bundleId[variant],
    supportsTablet: true,
    infoPlist: { NSFaceIDUsageDescription: 'Unlock PaintPro with Face ID.' },
  },
  android: {
    package: bundleId[variant],
    adaptiveIcon: {
      // Logo: "Roller P" from the PaintPro App Logo canvas. Monsoon Blue behind the roller.
      backgroundColor: '#2F5F98',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // Add ACCESS_FINE_LOCATION only if geo-tagging is turned on (guide §13).
    permissions: ['CAMERA'],
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-secure-store',
    'expo-sqlite',
    ['expo-notifications', { color: '#0071E3' }],
    'expo-font',
    ['expo-location', { locationWhenInUsePermission: 'PaintPro uses your location to save where a project site is, and to note where attendance is marked from. Only while you use the app.', isAndroidBackgroundLocationEnabled: false, isIosBackgroundLocationEnabled: false }],
    ['expo-image-picker', { cameraPermission: 'PaintPro uses the camera for site photos and expense receipts.', photosPermission: false, microphonePermission: false }],
    ['expo-splash-screen', { image: './assets/splash-icon.png', backgroundColor: '#142033', imageWidth: 160 }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    appVariant: variant,
    eas: { projectId: 'f8ffe116-9446-42a0-8398-e35174ae7688' },
  },
  // Expo account that owns the EAS project (expo.dev/accounts/ksmade/projects/paintpro).
  owner: 'ksmade',
  // Over-the-air updates (expo-updates): each build listens on its eas.json channel.
  // runtimeVersion follows `version`, so bump `version` whenever native code changes.
  updates: { url: 'https://u.expo.dev/f8ffe116-9446-42a0-8398-e35174ae7688' },
  runtimeVersion: { policy: 'appVersion' },
};

/**
 * Android build settings. The EAS build machine ran out of memory ("Gradle build daemon
 * disappeared") compiling the native code of Skia, worklets and screens for four CPU types
 * at once. So:
 * - development builds compile for arm64-v8a only (every phone from the last ~8 years);
 * - preview/production add armeabi-v7a (older 32-bit phones). x86/x86_64 are emulator-only;
 * - Gradle runs one job at a time with a 3 GB heap and Kotlin in-process, leaving memory
 *   for the C++ compilers (they run outside the Gradle heap).
 */
const abis = variant === 'development' ? 'arm64-v8a' : 'arm64-v8a,armeabi-v7a';
const withAndroidBuildLimits: ConfigPlugin = (c) =>
  withGradleProperties(c, (mod) => {
    const set = (key: string, value: string) => {
      mod.modResults = mod.modResults.filter((p) => !(p.type === 'property' && p.key === key));
      mod.modResults.push({ type: 'property', key, value });
    };
    set('reactNativeArchitectures', abis);
    // One job at a time and a smaller Gradle heap, so the C++ compilers (separate processes,
    // outside the heap) have memory left. Kotlin compiles inside Gradle, not in a 2nd JVM.
    set('org.gradle.workers.max', '1');
    set('org.gradle.parallel', 'false');
    set('org.gradle.jvmargs', '-Xmx3g -XX:MaxMetaspaceSize=768m -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8');
    set('kotlin.compiler.execution.strategy', 'in-process');
    return mod;
  });

export default withAndroidBuildLimits(config);
