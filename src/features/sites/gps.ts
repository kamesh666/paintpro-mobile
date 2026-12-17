import { requireOptionalNativeModule } from 'expo';
import type * as LocationModule from 'expo-location';

/** expo-location has native code: an app built before 0.1.3 doesn't have it, so check first. */
export const gpsAvailable = !!requireOptionalNativeModule('ExpoLocation');

let mod: typeof LocationModule | null | undefined;
function L(): typeof LocationModule | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  if (mod === undefined) mod = gpsAvailable ? (require('expo-location') as typeof LocationModule) : null;
  return mod;
}

export type Fix = { lat: number; lng: number; accuracy: number | null };
export class GpsError extends Error {
  constructor(public kind: 'unavailable' | 'denied' | 'off' | 'failed', message: string) { super(message); }
}

/** One accurate reading. Asks for "while using the app" permission the first time. */
export async function currentFix(timeoutMs = 30_000): Promise<Fix> {
  const Location = L();
  if (!Location) throw new GpsError('unavailable', 'Install the latest version of the app to use GPS.');
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) {
    throw new GpsError('denied', perm.canAskAgain ? 'Allow location to save where the site is.' : 'Location is turned off for PaintPro. Turn it on in your phone’s Settings.');
  }
  if (!(await Location.hasServicesEnabledAsync())) throw new GpsError('off', 'Turn on Location (GPS) on your phone and try again.');
  try {
    const p = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }), timeoutMs);
    return { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy ?? null };
  } catch (e) {
    throw new GpsError('failed', (e as Error).message || 'Couldn’t get a GPS reading. Step outside and try again.');
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('GPS took too long. Step outside and try again.')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
