import { useMemo, useState } from 'react';
import { Linking, RefreshControl, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { format, parseISO, subDays } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { useCheckins, useRadius } from '@/data/repositories/checkinRepos';
import { useServerFeatures } from '@/data/repositories/siteRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { AppText } from '@/components/AppText';
import { FilterChips } from '@/components/Controls';
import { NavBar, Screen } from '@/components/Chrome';
import { Chip, EmptyState, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { checkinLine, timeLabel, type CheckinRow } from '@/features/attendance/checkins';
import { mapsLink, routeLink, siteLatLng } from '@/features/sites/location';

type Show = 'away' | 'all';
const TONE = { ok: 'ok', away: 'bad', no_gps: 'warn', no_pin: 'mute' } as const;
const CHIP = { ok: 'At site', away: 'Away', no_gps: 'No GPS', no_pin: 'No pin' } as const;

/** Where attendance was marked from, last 14 days. Opened from the bell's "marked away" alerts. */
export default function CheckinsScreen() {
  const ws = useWorkspace();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string }>();
  const features = useServerFeatures();
  const q = useCheckins();
  const sites = useSites();
  const radius = useRadius();
  const [show, setShow] = useState<Show>(params.id ? 'all' : 'away');
  const site = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s])), [sites.data]);

  const rows = (q.data ?? []).filter((c) => show === 'all' || c.status === 'away');
  const byDay = useMemo(() => {
    const m = new Map<string, CheckinRow[]>();
    for (const c of rows) m.set(c.date, [...(m.get(c.date) ?? []), c]);
    return [...m.entries()];
  }, [rows]);

  if (ws.role !== 'Contractor') return <Redirect href="/today" />;

  const open = (c: CheckinRow) => {
    const s = site.get(c.site_id);
    const pin = s ? siteLatLng(s) : null;
    const at = c.latitude != null && c.longitude != null ? { lat: c.latitude, lng: c.longitude } : null;
    const url = at && pin ? routeLink(at, pin) : at ? mapsLink(at) : pin ? mapsLink(pin) : null;
    if (!url) return toast.info('No location to show', c.gps_note ?? 'The phone didn’t give a GPS reading.');
    Linking.openURL(url).catch(() => toast.error('Couldn’t open Maps'));
  };
  const dayTitle = (d: string) => {
    const today = format(new Date(), 'yyyy-MM-dd');
    return d === today ? 'Today' : d === format(subDays(new Date(), 1), 'yyyy-MM-dd') ? 'Yesterday' : format(parseISO(d), 'EEE d MMM');
  };

  return (
    <View style={{ flex: 1 }}>
      <NavBar title="Where attendance was marked" />
      <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />} contentContainerStyle={{ gap: 14, paddingTop: 8, paddingBottom: 40 }}>
        <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
          When attendance is saved, the phone records where it was. Further than {radius} m from the site pin shows as Away. Change the distance in Business details.
        </AppText>
        <FilterChips label="Show" value={show} onChange={setShow} options={[{ value: 'away', label: 'Away only' }, { value: 'all', label: 'All' }]} />
        {features.data?.checkins === false ? (
          <EmptyState title="Not switched on yet" body="Needs a one-time database update before locations are recorded." />
        ) : q.isPending ? <ListSkeleton rows={5} /> : byDay.length === 0 ? (
          <EmptyState title={show === 'away' ? 'Nobody marked away from a site' : 'No check-ins yet'} body="Last 14 days. Sites need a saved pin to be checked." />
        ) : byDay.map(([day, list]) => (
          <View key={day} style={{ gap: 8 }}>
            <SectionTitle title={dayTitle(day)} />
            <ListGroup>
              {list.map((c) => {
                const st = (c.status in TONE ? c.status : 'no_pin') as keyof typeof TONE;
                return (
                  <ListRow key={c.id} onPress={() => open(c)} chevron
                    title={`${site.get(c.site_id)?.site_name ?? 'Site'} · ${timeLabel(c.marked_at)}`}
                    subtitle={`${c.marked_by_name ?? 'Someone'} · ${c.painters} ${c.painters === 1 ? 'painter' : 'painters'}\n${checkinLine(c)}`}
                    right={<Chip label={CHIP[st]} tone={TONE[st]} />}
                    accessibilityLabel={`${site.get(c.site_id)?.site_name ?? 'Site'}, ${timeLabel(c.marked_at)}, ${c.marked_by_name ?? ''}, ${checkinLine(c)}. Opens the map.`} />
                );
              })}
            </ListGroup>
          </View>
        ))}
      </Screen>
    </View>
  );
}
