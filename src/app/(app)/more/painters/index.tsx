import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useAttendanceDay, useLabours } from '@/data/repositories/fieldRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { NavBar } from '@/components/Chrome';
import { Avatar, Chip, EmptyState, ListRow } from '@/components/Surfaces';
import { Fab, FilterChips, SearchField } from '@/components/Controls';
import { filterPainters, isActivePainter, roleCounts, whereToday, type PainterFilter } from '@/features/painters/logic';
import { ListSkeleton } from '@/components/Skeleton';

const short: Record<string, string> = { 'Master Painter': 'Master', 'Spray Specialist': 'Spray' };

/** Painters — the "Painters" artboard. */
export default function PaintersScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const labours = useLabours();
  const today = useAttendanceDay(format(new Date(), 'yyyy-MM-dd'));
  const sites = useSites();
  const [filter, setFilter] = useState<PainterFilter>('all');
  const [q, setQ] = useState('');

  const all = labours.data ?? [];
  const rows = useMemo(() => filterPainters(all, filter, q), [all, filter, q]);
  const where = useMemo(() => whereToday(today.data ?? []), [today.data]);
  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const active = all.filter(isActivePainter).length;
  const inactive = all.length - active;

  const options = [
    { value: 'all', label: 'All' },
    ...roleCounts(all).map((r) => ({ value: r.role, label: `${short[r.role] ?? r.role} ${r.count}` })),
    ...(inactive > 0 ? [{ value: 'inactive', label: `Inactive ${inactive}` }] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar transparent />
      <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <AppText variant="largeTitle" accessibilityRole="header">Painters</AppText>
          <AppText variant="caption">{active} working{inactive ? ` · ${inactive} inactive` : ''}</AppText>
        </View>
        <SearchField value={q} onChange={setQ} placeholder="Search name or phone" />
      </View>
      <View style={{ paddingBottom: 12 }}>
        <FilterChips label="Filter painters" value={filter} onChange={setFilter} options={options} />
      </View>

      {labours.isPending ? (
        <ListSkeleton rows={7} label="Loading painters" />
      ) : labours.isError && !labours.data ? (
        <EmptyState title="Couldn't load painters" body="Connect once to load the list; after that it opens offline." />
      ) : rows.length === 0 ? (
        <EmptyState title={q ? 'No match' : filter === 'inactive' ? 'No inactive painters' : 'No painters yet'}
          body={!q && filter === 'all' && can('painters.manage') ? 'Tap + to add your first painter.' : undefined} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, paddingBottom: 96 }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.rowLine }} />}
          renderItem={({ item: l }) => {
            const active = isActivePainter(l);
            const w = where.get(l.id);
            const chip = !active
              ? <Chip label={l.is_deleted ? 'Removed' : 'Inactive'} tone="mute" />
              : w === undefined ? <Chip label="Off today" tone="mute" />
              : <Chip label={w === null ? 'Casual' : (siteName.get(w) ?? 'Site').split(' ')[0]} tone="acc" />;
            return (
              <ListRow left={<Avatar label={initials(l.name)} />} title={l.name}
                subtitle={`${l.role} · ${formatINR(l.daily_wage)} a shift`} right={chip}
                onPress={() => router.push({ pathname: '/more/painters/[id]', params: { id: l.id } })} />
            );
          }}
        />
      )}
      {can('painters.manage') ? <Fab label="New painter" onPress={() => router.push('/more/painters/edit')} /> : null}
    </View>
  );
}
