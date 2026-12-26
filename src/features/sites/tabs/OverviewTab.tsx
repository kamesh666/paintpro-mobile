import { useMemo } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { calculateStageBurnDownMetrics } from '@shared/lib/calculators/stage-allocator';
import type { Attendance, SiteStage } from '@shared/types';
import { toWeb } from '@/features/today/summary';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Chrome';
import { Card, Chip, FigureGrid, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { barTone, latestFeed, weeklyShifts, type SiteRow } from '../logic';
import { useSitesWithMoney } from '../useSiteData';
import { SiteLocationCard } from '../SiteLocationCard';

const dayLabel = (d: string) => { const p = parseISO(d); return isToday(p) ? 'Today' : isYesterday(p) ? 'Yest.' : format(p, 'd MMM'); };

export function OverviewTab({ site }: { site: SiteRow }) {
  const { colors } = useTheme();
  const data = useSitesWithMoney();
  const x = data.bySite.get(site.id);
  const today = format(new Date(), 'yyyy-MM-dd');
  const weeks = useMemo(() => weeklyShifts(data.attendance, site.id, today, 4), [data.attendance, site.id, today]);
  const feed = useMemo(() => data.ledger ? latestFeed(site.id, data.attendance, data.ledger.materials, data.ledger.expenses) : [],
    [data.ledger, data.attendance, site.id]);
  const stages = useMemo(() => {
    const st = (data.ledger?.stages ?? []).filter((s) => s.site_id === site.id);
    return st.length ? calculateStageBurnDownMetrics(toWeb<SiteStage>(st), toWeb<Attendance>(data.attendance.filter((a) => a.site_id === site.id))) : null;
  }, [data.ledger, data.attendance, site.id]);

  const m = x?.money;
  const max = Math.max(1, ...weeks.map((w) => w.shifts));
  const pctOf = (v: number) => (m && m.budget > 0 ? (v / m.budget) * 100 : 0);

  return (
    <Screen refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={data.refetch} />} contentContainerStyle={{ gap: 16, paddingTop: 12, paddingBottom: 32 }}>
      <SiteLocationCard site={site} />
      {m && m.budget > 0 ? (
        <Card>
          <View style={{ padding: 16, paddingBottom: 8, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <AppText variant="caption">Budget used</AppText>
              <AppText variant="figure" numeric tone={barTone(m.usedPct) === 'acc' ? 'ink' : barTone(m.usedPct) === 'warn' ? 'warn' : 'bad'}>{m.usedPct}%</AppText>
            </View>
            <Bar height={8} label={`Budget used ${m.usedPct}%`} segments={[
              { pct: pctOf(m.labour), tone: 'acc' }, { pct: pctOf(m.contractorMaterial), tone: 'ok' }, { pct: pctOf(m.pettyCash), tone: 'warn' },
            ]} />
            <View style={{ flexDirection: 'row', gap: 14 }}>
              {([['Labour', colors.acc], ['Material', colors.ok], ['Other', colors.warn]] as const).map(([l, c]) => (
                <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: c }} />
                  <AppText style={{ fontSize: 12, color: colors.ink2 }}>{l}</AppText>
                </View>
              ))}
            </View>
          </View>
        </Card>
      ) : null}

      {m && data.seesMoney ? (
        <FigureGrid figures={[
          { label: site.site_type === 'Contract' ? 'Budget' : 'Billed so far', value: formatINR(m.billing) },
          { label: 'Spent', value: formatINR(m.spent) },
          { label: 'Received', value: formatINR(m.received), tone: 'ok' },
          { label: 'Expected profit', value: formatINR(m.expectedProfit), tone: m.health === 'critical' ? 'bad' : m.health === 'warning' ? 'warn' : undefined },
        ]} />
      ) : m ? (
        <FigureGrid figures={[
          { label: 'Shifts so far', value: String(m.shifts) },
          { label: 'Painters today', value: String(x?.todayPainters ?? 0) },
        ]} />
      ) : null}

      <View style={{ gap: 8 }}>
        <SectionTitle title={`Shifts per week${stages ? ` · ${stages.totalConsumedShifts} of ${stages.totalAllocatedShifts} planned` : ''}`} />
        <Card>
          <View style={{ padding: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 132 }}
            accessible accessibilityLabel={`Shifts per week: ${weeks.map((w) => `${w.label} ${w.shifts}`).join(', ')}`}>
            {weeks.map((w, i) => {
              const last = i === weeks.length - 1;
              return (
                <View key={w.from} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                  <AppText variant="caption" numeric style={{ fontSize: 12 }}>{w.shifts}</AppText>
                  <View style={{ width: '100%', height: Math.max(2, (w.shifts / max) * 70), backgroundColor: last ? colors.acc : colors.line2, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
                  <AppText variant="caption" style={last ? { color: colors.accInk, fontWeight: '600' } : undefined}>{w.label}</AppText>
                </View>
              );
            })}
          </View>
        </Card>
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle title="Latest" />
        {feed.length === 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Nothing recorded yet.</AppText> : (
          <ListGroup>
            {feed.map((f, i) => (
              <ListRow key={i} title={f.text} left={<Chip label={f.kind === 'attendance' ? 'Attend.' : f.kind === 'material' ? 'Material' : 'Expense'}
                tone={f.kind === 'attendance' ? 'acc' : f.kind === 'material' ? 'ok' : 'warn'} />}
                right={<AppText variant="caption">{dayLabel(f.date)}</AppText>} />
            ))}
          </ListGroup>
        )}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <Button title="Mark attendance here" icon="attendance" variant="secondary"
          onPress={() => router.push({ pathname: '/attendance', params: { site: site.id, at: String(Date.now()) } })} />
      </View>
    </Screen>
  );
}
