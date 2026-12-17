import { requireOptionalNativeModule } from 'expo';
import type * as NotificationsModule from 'expo-notifications';

/**
 * expo-notifications has native code. An app built before it was added (or Expo Go) doesn't
 * have it, and importing the package then throws at load time and takes the whole app down.
 * So check for the native side first and load the package only when it's there.
 */
export const notificationsAvailable =
  !!requireOptionalNativeModule('ExpoPushTokenManager') && !!requireOptionalNativeModule('ExpoNotificationScheduler');

let mod: typeof NotificationsModule | null | undefined;
export function notifications(): typeof NotificationsModule | null {
  if (mod === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = notificationsAvailable ? (require('expo-notifications') as typeof NotificationsModule) : null;
  }
  return mod;
}
