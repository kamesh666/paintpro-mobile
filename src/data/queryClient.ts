import { defaultShouldDehydrateQuery, QueryClient, type Query } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import Storage from '@/data/kvStore';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 7 * 24 * 60 * 60 * 1000, // keep a week so screens open offline
      retry: 2,
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'online' },
  },
});

/** Persisted cache: every screen opens instantly with the last-known data (guide §9). */
export const queryPersister = createAsyncStoragePersister({
  storage: Storage,
  key: 'paintpro.query-cache',
  throttleTime: 2_000,
});

/** Workers' bank details stay in memory only: account numbers are never written to the phone's storage. */
export const keepOnPhone = (query: Query) => query.queryKey[0] !== 'bank' && defaultShouldDehydrateQuery(query);

/** Query keys are always scoped by org. */
export const qk = {
  me: (uid: string) => ['me', uid] as const,
  sites: (orgId: string) => ['sites', orgId] as const,
  labours: (orgId: string) => ['labours', orgId] as const,
  attendance: (orgId: string, date: string) => ['attendance', orgId, date] as const,
  team: (orgId: string) => ['team', orgId] as const,
  outbox: ['outbox'] as const,
};
