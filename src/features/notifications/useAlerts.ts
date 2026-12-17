import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import Storage from '@/data/kvStore';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { useCheckins } from '@/data/repositories/checkinRepos';
import { useSync } from '@/data/SyncProvider';
import { usePayWeek } from '@/features/pay/usePayWeek';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { buildAlerts, type AppAlert } from './alerts';

const iso = (d: Date) => format(d, 'yyyy-MM-dd');

/** The time, refreshed each minute, so 10 AM and Saturday alerts appear without reopening the app. */
export function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), everyMs); return () => clearInterval(t); }, [everyMs]);
  return now;
}

/** Everything the alerts need, in one place for the bell, the list and the phone reminders. */
export function useAlertInput(now: Date) {
  const { can } = useRole();
  const ws = useWorkspace();
  const sync = useSync();
  const contractor = ws.role === 'Contractor';
  const checkins = useCheckins();
  const money = useSitesWithMoney();
  const monday = startOfWeek(now, { weekStartsOn: 1 });
  const thisWeek = usePayWeek(iso(monday), iso(addDays(monday, 6)));
  const lastWeek = usePayWeek(iso(addDays(monday, -7)), iso(addDays(monday, -1)));
  const budgetUsed = useMemo(() => new Map([...money.bySite].map(([id, x]) => [id, x.money.usedPct])), [money.bySite]);
  const ready = !money.isPending;
  return {
    ready,
    input: {
      now, sites: money.sites, attendance: money.attendance, budgetUsed, seesMoney: can('payroll.view'),
      thisWeek: thisWeek.overview ?? null, lastWeek: lastWeek.overview ?? null,
      sync: { pending: sync.pending, failed: sync.failed, lastSyncedAt: sync.lastSyncedAt },
      checkins: contractor ? checkins.data : undefined, myId: ws.userId,
    },
  };
}

// --- Read state, kept on the phone ---
const KEY = 'paintpro.alertsSeen.v1';
let seen: Set<string> | null = null;
const listeners = new Set<(s: Set<string>) => void>();
function readSeen(): Set<string> {
  if (seen) return seen;
  try { seen = new Set(JSON.parse(Storage.getItemSync(KEY) ?? '[]') as string[]); } catch { seen = new Set(); }
  return seen!;
}
function writeSeen(next: Set<string>) {
  // Keep the newest 300 ids; old days' ids are never shown again.
  seen = new Set([...next].slice(-300));
  Storage.setItem(KEY, JSON.stringify([...seen])).catch(() => {});
  listeners.forEach((l) => l(seen!));
}

/** Alerts for the bell and the Notifications screen, with unread state. */
export function useAlerts() {
  const now = useNow();
  const { ready, input } = useAlertInput(now);
  const alerts: AppAlert[] = useMemo(() => (ready ? buildAlerts(input) : []),
    // input is rebuilt every render; these are the values it is made of.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, now, input.sites, input.attendance, input.budgetUsed, input.seesMoney, input.thisWeek, input.lastWeek, input.sync.pending, input.sync.failed, input.sync.lastSyncedAt, input.checkins]);
  const [read, setRead] = useState<Set<string>>(readSeen);
  useEffect(() => { listeners.add(setRead); return () => { listeners.delete(setRead); }; }, []);
  const unread = alerts.filter((a) => !read.has(a.id));
  const markAllRead = useCallback(() => {
    const cur = readSeen();
    if (alerts.every((a) => cur.has(a.id))) return;
    writeSeen(new Set([...cur, ...alerts.map((a) => a.id)]));
  }, [alerts]);
  return { alerts, unread, isRead: (id: string) => read.has(id), markAllRead, ready };
}
