import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { addDays, format, startOfWeek } from 'date-fns';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { useBusiness } from '@/features/business/useBusiness';
import { fetchBankAccounts, shareHtmlAsPdf } from '@/data/repositories/payRepos';
import { bankSheetHtml, bankSheetRows } from '@/features/pay/bankSheet';
import { ExportSheet } from '@/features/pay/ExportSheet';
import { formatWeekLabel } from '@shared/utils/dateUtils';
import { Button } from '@/components/Button';
import { initials } from '@/auth/workspace';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Icon } from '@/components/Icon';
import { FilterChips } from '@/components/Controls';
import { Screen, ScreenHeader, SyncBadge } from '@/components/Chrome';
import { Avatar, Card, Chip, EmptyState, ListGroup, ListRow } from '@/components/Surfaces';
import { payRowNote } from '@/features/pay/logic';
import { usePayWeek } from '@/features/pay/usePayWeek';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const iso = (d: Date) => format(d, 'yyyy-MM-dd');

/** Pay — the "Pay this week" artboard. */
export default function PayScreen() {
  const toast = useToast();
  const { can } = useRole();
  const ws = useWorkspace();
  const biz = useBusiness();
  const { colors } = useTheme();
  const thisMonday = startOfWeek(new Date(), { weekStartsOn: 1 });
  const [monday, setMonday] = useState(thisMonday);
  const start = iso(monday);
  const end = iso(addDays(monday, 6));
  const week = usePayWeek(start, end);
  const [filter, setFilter] = useState<'all' | 'topay' | 'paid'>('all');
  const [exporting, setExporting] = useState(false);
  const isThis = start === iso(thisMonday);

  const rows = useMemo(() => (week.rows ?? []).filter((r) =>
    filter === 'all' ? true : filter === 'paid' ? r.status.label === 'Paid' : r.status.label === 'To pay' || r.status.label === 'Part paid'), [week.rows, filter]);

  if (!can('payroll.view')) return <Redirect href="/today" />;
  const o = week.overview;
  const toPayCount = (week.rows ?? []).filter((r) => r.status.label === 'To pay' || r.status.label === 'Part paid').length;
  const paidCount = (week.rows ?? []).filter((r) => r.status.label === 'Paid').length;
  const kv = (k: string, v: string) => (
    <View style={[styles.kv, { borderBottomColor: colors.rowLine }]}><AppText tone="ink2" style={{ fontSize: 14 }}>{k}</AppText><AppText numeric style={{ fontSize: 14, fontFamily: font.semibold }}>{v}</AppText></View>
  );

  return (
    <Screen refreshControl={<RefreshControl refreshing={week.query.isRefetching} onRefresh={() => { week.query.refetch(); }} />}>
      <ScreenHeader title="Pay" right={<SyncBadge />} />
      <View style={styles.weekRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => setMonday(addDays(monday, -7))}
          style={[styles.ib, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Icon name="back" size={18} color={colors.ink2} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="title3">{format(monday, 'd')} – {format(addDays(monday, 6), 'd MMM')}</AppText>
          <AppText variant="caption">{isThis ? 'This week' : format(monday, 'yyyy')}</AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={isThis} onPress={() => setMonday(addDays(monday, 7))}
          style={[styles.ib, { backgroundColor: colors.surface, borderColor: colors.line, opacity: isThis ? 0.4 : 1 }]}>
          <Icon name="chevronRight" size={18} color={colors.ink2} strokeWidth={2} />
        </Pressable>
      </View>

      {!o ? (week.query.isPending ? <ListSkeleton figures={2} rows={6} /> : <EmptyState title="Couldn't load payroll" body={week.query.isError ? 'Connect once to load it.' : undefined} />) : (
        <>
          <Card>
            <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 }}>
              {kv('Wages earned', formatINR(o.totalGrossEarned))}
              {o.totalAdvancesDeducted ? kv('Advances taken back', `− ${formatINR(o.totalAdvancesDeducted)}`) : null}
              {o.totalPastPendingArrears ? kv('Left over from last week', `+ ${formatINR(o.totalPastPendingArrears)}`) : null}
              {o.totalAdvanceCarriedIn ? kv('Advances carried in', `− ${formatINR(o.totalAdvanceCarriedIn)}`) : null}
              <View style={styles.tot}>
                <AppText variant="title3">To pay</AppText>
                <AppText variant="figure" numeric>{formatINR(o.totalNetPayable)}</AppText>
              </View>
              {o.totalNetPayable > 0 ? (
                <>
                  <View style={{ marginTop: 10 }}><Bar segments={[{ pct: (o.totalDisbursed / o.totalNetPayable) * 100, tone: 'ok' }]} label={`${formatINR(o.totalDisbursed)} paid`} /></View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                    <AppText variant="caption" tone="ok" style={{ fontFamily: font.semibold }}>{formatINR(o.totalDisbursed)} paid</AppText>
                    <AppText variant="caption" tone="ink2">{formatINR(o.totalRemainingPending)} left</AppText>
                  </View>
                </>
              ) : null}
              {o.duplicateRecordCount > 0 ? (
                <AppText variant="caption" tone="warn" style={{ marginTop: 8 }}>{o.duplicateRecordCount} duplicate payment {o.duplicateRecordCount === 1 ? 'record' : 'records'} this week — review in the web app.</AppText>
              ) : null}
            </View>
          </Card>

          <View style={{ paddingHorizontal: 16, flexDirection: 'row', gap: 8 }}>
            <Button title="Export" icon="share" variant="secondary" style={{ flex: 1 }} onPress={() => setExporting(true)} />
          {o.totalRemainingPending > 0 ? (
              <Button title="Bank sheet" icon="share" variant="secondary" style={{ flex: 1 }} onPress={async () => {
                try {
                  const banks = await fetchBankAccounts(ws.orgId);
                  await shareHtmlAsPdf(bankSheetHtml(bankSheetRows(o.statements, banks), { business: biz, weekLabel: formatWeekLabel(start, end) }), 'Bank transfer sheet');
                } catch (e) { toast.error("Couldn't make the sheet", `${(e as Error).message}${'\n\n'}Bank details need internet.`); }
              }} />
          ) : null}
          </View>
          <ExportSheet visible={exporting} onClose={() => setExporting(false)} statements={o.statements} weekStart={start} weekEnd={end} />

          <FilterChips label="Filter painters" value={filter} onChange={setFilter} options={[
            { value: 'all', label: `All ${(week.rows ?? []).length}` }, { value: 'topay', label: `To pay ${toPayCount}` }, { value: 'paid', label: `Paid ${paidCount}` },
          ]} />

          {rows.length === 0 ? <EmptyState title={filter === 'paid' ? 'Nobody paid yet' : 'Nothing to pay this week'} /> : (
            <ListGroup>
              {rows.map(({ s, status }) => (
                <ListRow key={s.labour.id} left={<Avatar label={initials(s.labour.name)} />} title={s.labour.name}
                  subtitle={`${s.totalShiftsWorked} shifts${payRowNote(s)}`}
                  onPress={() => router.push({ pathname: '/pay/[labourId]', params: { labourId: s.labour.id, week: start } })}
                  right={<View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <AppText variant="title3" numeric>{formatINR(status.label === 'Paid' ? s.amountPaid : Math.max(0, s.totalPayableAmount - s.amountPaid))}</AppText>
                    <Chip label={status.label} tone={status.tone} />
                  </View>} />
              ))}
            </ListGroup>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  ib: { width: 40, height: 40, borderWidth: 1, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1 },
  tot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 10 },
});

