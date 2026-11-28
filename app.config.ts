import type { ExpoConfig } from 'expo/config';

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
  version: '0.1.0',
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
    'expo-font',
    ['expo-image-picker', { cameraPermission: 'PaintPro uses the camera for site photos and expense receipts.', photosPermission: false, microphonePermission: false }],
    ['expo-splash-screen', { image: './assets/splash-icon.png', backgroundColor: '#142033', imageWidth: 160 }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    appVariant: variant,
    // eas: { projectId: '…' }  ← add after `eas init`
  },
};

export default config;
