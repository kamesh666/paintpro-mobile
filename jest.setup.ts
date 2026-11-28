// expo-crypto's native module isn't available under Jest.
jest.mock('expo-crypto', () => {
  const { randomUUID, randomBytes } = require('crypto');
  return { randomUUID: () => randomUUID(), getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) };
});
