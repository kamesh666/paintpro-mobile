import { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useEquipment } from '@/data/repositories/phase3Repos';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { FilterChips } from '@/components/Controls';
import { NavBar, Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState, ListGroup, ListRow } from '@/components/Surfaces';
import { equipmentChip, equipmentSummary, filterEquipment, openTransferFor, whereLine, type EquipFilter } from '@/features/equipment/logic';
import { ListSkeleton } from '@/components/Skeleton';

/** Equipment — the "Equipment" artboard. */
export default function EquipmentScreen() {
  const { colors } = useTheme();
  const q = useEquipment();
  const [filter, setFilter] = useState<EquipFilter>('all');
  const items = q.data?.items ?? [];
  const sum = equipmentSummary(items);
  const rows = useMemo(() => filterEquipment(items, filter), [items, filter]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <NavBar transparent />
      <AppText variant="largeTitle" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>Equipment</AppText>
      <Card>
        <View style={{ flexDirection: 'row' }}>
          {([['At sites', sum.atSites, 'ink'], ['In depot', sum.inDepot, 'ink'], ['Needs care', sum.needsCare, sum.needsCare ? 'bad' : 'ink']] as const).map(([l, v, tone], i) => (
            <View key={l} style={[styles.fig, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.rowLine }]}>
              <AppText variant="caption">{l}</AppText>
              <AppText variant="figure" numeric tone={tone}>{v}</AppText>
            </View>
          ))}
        </View>
      </Card>
      <FilterChips label="Filter equipment" value={filter} onChange={setFilter} options={[
        { value: 'all', label: `All ${sum.total}` }, { value: 'site', label: 'At sites' }, { value: 'depot', label: 'Depot' },
        ...(sum.moving ? [{ value: 'moving' as const, label: `On the way ${sum.moving}` }] : []),
        ...(sum.needsCare ? [{ value: 'care' as const, label: `Needs care ${sum.needsCare}` }] : []),
      ]} />
      {q.isPending ? <ListSkeleton /> : q.isError && !q.data ? <EmptyState title="Couldn't load equipment" body="Connect once to load it." />
        : rows.length === 0 ? <EmptyState title="Nothing here" body="Add equipment in the web app; dispatch and checks work here." /> : (
          <ListGroup>
            {rows.map((e) => {
              const chip = equipmentChip(e);
              return (
                <ListRow key={e.id} title={e.name} subtitle={whereLine(e, openTransferFor(q.data!.transfers, e.id))}
                  onPress={() => router.push({ pathname: '/more/equipment/[id]', params: { id: e.id } })}
                  left={<View style={[styles.code, { backgroundColor: colors.wash2 }]}><AppText style={{ fontSize: 11, fontFamily: font.semibold, color: colors.ink2 }}>{e.equipment_code}</AppText></View>}
                  right={<Chip label={chip.label} tone={chip.tone} />} />
              );
            })}
          </ListGroup>
        )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fig: { flex: 1, paddingHorizontal: 14, paddingVertical: 12 },
  code: { minWidth: 52, height: 28, paddingHorizontal: 6, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
