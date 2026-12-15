import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Fab, SearchField } from '@/components/Controls';
import { Screen, ScreenHeader } from '@/components/Chrome';
import { Icon } from '@/components/Icon';
import { Card, EmptyState } from '@/components/Surfaces';
import { quickTotals, useQuickEstimates } from '@/features/estimates/quickEstimates';

/** Estimation — quotes for clients before there's a project. Newest first; tap to edit, + to start one. */
export default function EstimatesScreen() {
  const { colors } = useTheme();
  const { list, create } = useQuickEstimates();
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...list]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter((e) => !needle || `${e.client} ${e.place} ${e.phone} ${e.number}`.toLowerCase().includes(needle));
  }, [list, q]);

  const start = () => {
    const e = create();
    router.push({ pathname: '/more/estimates/[id]', params: { id: e.id } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Screen contentGap={12}>
        <ScreenHeader back="More" title="Estimation" />
        <AppText variant="caption" style={{ paddingHorizontal: 20, marginTop: -6 }}>
          Quote a client before the job is a project. Saved on this phone.
        </AppText>
        {list.length > 0 ? (
          <View style={{ paddingHorizontal: 16 }}>
            <SearchField value={q} onChange={setQ} placeholder="Client, place or quote no." />
          </View>
        ) : null}
        {list.length === 0 ? (
          <EmptyState title="No estimates yet" body="Tap + to measure a job, set your rates and send the client a quotation PDF." />
        ) : rows.length === 0 ? (
          <EmptyState title="No estimates match." />
        ) : rows.map((e) => {
          const t = quickTotals(e);
          return (
            <Pressable key={e.id} accessibilityRole="button"
              accessibilityLabel={`${e.client || 'Unnamed client'}, ${formatINR(t.final_estimate_total)}, quote ${e.number}`}
              onPress={() => router.push({ pathname: '/more/estimates/[id]', params: { id: e.id } })}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Card padded style={styles.card}>
                <View style={[styles.ico, { backgroundColor: colors.accWash }]}>
                  <Icon name="report" size={22} color={colors.accWashInk} strokeWidth={2} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="title3" numberOfLines={1}>{e.client || 'Unnamed client'}</AppText>
                  <AppText variant="caption" numberOfLines={1}>
                    {[e.place, `${e.categories.length} ${e.categories.length === 1 ? 'item' : 'items'}`].filter(Boolean).join(' · ')}
                  </AppText>
                  <AppText variant="caption" style={{ fontSize: 12 }}>{e.number} · {format(parseISO(e.updatedAt), 'd MMM')}</AppText>
                </View>
                <AppText variant="title3" numeric>{formatINR(t.final_estimate_total)}</AppText>
              </Card>
            </Pressable>
          );
        })}
        <View style={{ height: 72 }} />
      </Screen>
      <Fab label="New estimate" onPress={start} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ico: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
