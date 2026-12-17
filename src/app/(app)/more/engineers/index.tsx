import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useEngineers } from '@/data/repositories/phase3Repos';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Fab, FilterChips } from '@/components/Controls';
import { NavBar, Screen } from '@/components/Chrome';
import { Avatar, EmptyState, FigureGrid, ListGroup, ListRow } from '@/components/Surfaces';
import { portfolio, type EngineerRow } from '@/features/engineers/logic';
import { EngineerSheet } from '@/features/engineers/EngineerSheet';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { ListSkeleton } from '@/components/Skeleton';

/** Engineers & builders — the "Engineers and builders" artboard (contractor only). */
export default function EngineersScreen() {
  const { can } = useRole();
  const q = useEngineers();
  const data = useSitesWithMoney();
  const [filter, setFilter] = useState<'all' | 'Engineer' | 'Builder'>('all');
  const [editing, setEditing] = useState<Partial<EngineerRow> | null>(null);

  const all = q.data ?? [];
  const stats = useMemo(() => new Map(all.map((e) => [e.id, portfolio(e, data.sites, data.attendance, data.ledger?.payments ?? [])])), [all, data.sites, data.attendance, data.ledger]);
  const rows = all.filter((e) => filter === 'all' || e.entity_type === filter);
  const value = [...stats.values()].reduce((s, p) => s + p.value, 0);
  const commission = [...stats.values()].reduce((s, p) => s + p.commission, 0);
  const count = (t: string) => all.filter((e) => e.entity_type === t).length;

  if (!can('engineers.view')) return <Redirect href="/more" />;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <NavBar transparent />
        <View style={{ paddingHorizontal: 16 }}>
          <AppText variant="largeTitle" accessibilityRole="header">Engineers &amp; builders</AppText>
          <AppText variant="caption">People who send you work</AppText>
        </View>
        <FigureGrid figures={[{ label: 'Work referred', value: formatINR(value) }, { label: 'Commission', value: formatINR(commission), tone: commission ? 'warn' : undefined }]} />
        <FilterChips label="Filter" value={filter} onChange={setFilter} options={[
          { value: 'all', label: `All ${all.length}` }, { value: 'Engineer', label: `Engineers ${count('Engineer')}` }, { value: 'Builder', label: `Builders ${count('Builder')}` },
        ]} />
        {q.isPending ? <ListSkeleton /> : rows.length === 0 ? <EmptyState title="No one yet" body="Tap + to add an engineer or builder." /> : (
          <ListGroup>
            {rows.map((e) => {
              const p = stats.get(e.id)!;
              return (
                <ListRow key={e.id} left={<Avatar label={initials(e.name)} />} title={e.name}
                  subtitle={`${e.company_name || e.entity_type} · ${p.rows.length} ${p.rows.length === 1 ? 'site' : 'sites'} · ${Number(e.commission_rate_percent) ? `${e.commission_rate_percent}% commission` : 'no commission'}`}
                  onPress={() => router.push({ pathname: '/more/engineers/[id]', params: { id: e.id } })}
                  right={<View style={{ alignItems: 'flex-end' }}>
                    <AppText variant="title3" numeric>{formatINR(p.value)}</AppText>
                    <AppText variant="caption">{p.commission ? `${formatINR(p.commission)} comm.` : '—'}</AppText>
                  </View>} />
              );
            })}
          </ListGroup>
        )}
        <AppText variant="caption" style={{ paddingHorizontal: 16, paddingBottom: 72 }}>
          Sites count when linked to the engineer, or when the client name contains their name or company (same rule as the web).
        </AppText>
      </Screen>
      <Fab label="Add engineer or builder" onPress={() => setEditing({ entity_type: 'Engineer', commission_rate_percent: 0 })} />
      <EngineerSheet value={editing} onClose={() => setEditing(null)} />
    </View>
  );
}
