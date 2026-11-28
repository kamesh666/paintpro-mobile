import * as Crypto from 'expo-crypto';

/**
 * Phone-generated text ids in the web app's `prefix-timestamp-random` format,
 * so records created offline never clash with web ones.
 */
export function newId(prefix: string): string {
  const rand = Crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export const uuid = () => Crypto.randomUUID();
