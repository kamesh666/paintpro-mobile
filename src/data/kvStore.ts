import Storage from 'expo-sqlite/kv-store';

/**
 * The one way into expo-sqlite's key-value store. Import Storage from here, never from
 * 'expo-sqlite/kv-store' directly.
 *
 * Why: the store opens its database lazily and runs a setup transaction on first use. If the
 * first sync call (theme, saved shades) and the first async call (session, query cache) race
 * at launch, the two setup transactions share one native connection and one commits the
 * other's, giving "cannot commit - no transaction is active". Opening it synchronously here,
 * at import time, means the setup has finished before anything async can start.
 */
try { Storage.getItemSync('__kv_warm__'); } catch { /* the store retries on next use */ }

export default Storage;
