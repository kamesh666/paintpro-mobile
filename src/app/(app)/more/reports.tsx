import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useWorkspace } from '@/auth/AuthProvider';
import { useBusiness } from '@/features/business/useBusiness';
import type { Business } from '@/features/business/business';
import { can } from '@/auth/permissions';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useSiteLedger } from '@/data/repositories/siteRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { shareHtmlAsPdf, shareTextFile } from '@/data/repositories/payRepos';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { Banner, NavBar, Segmented } from '@/components/Chrome';
import { Card, EmptyState, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { getFiscalStartYear } from '@shared/utils/fiscalYear';
import { formatWeekLabel, getMondayAndSundayOfWeek, getNextWeek, getPreviousWeek } from '@shared/utils/dateUtils';
import {
  REPORTS, casualWork, materialOverrun, painterBalances, painterWeekly, paymentModes, reportCsv, reportHtml, siteProfit, wagesByMonth,
  type ReportData, type ReportId, type ReportSpec,
} from '@/features/reports/logic';
import { ListSkeleton } from '@/components/Skeleton';

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const short = (n: number) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));

/** Reports — the "Reports" artboard. Contractor only (profitability.view). */
export default function Reports() {
  const ws = useWorkspace();
  const biz = useBusiness();
  const { colors } = useTheme();
  const today = useTodayData();
  const ledger = useSiteLedger();
  const sites = useSites();
  const thisFy = getFiscalStartYear();
  const [fy, setFy] = useState(thisFy);
  const [open, setOpen] = useState<ReportId | null>(null);
  const [week, setWeek] = useState(() => getPreviousWeek(getMondayAndSundayOfWeek().monday));

  const data: ReportData | null = useMemo(() => {
    if (!today.data || !ledger.data || !sites.data) return null;
    return {
      labours: today.data.labours, attendance: today.data.attendance, advances: today.data.advances, payments: today.data.payments ?? [],
      sites: sites.data, materials: ledger.data.materials, expenses: ledger.data.expenses, clientPayments: ledger.data.payments ?? [],
    };
  }, [today.data, ledger.data, sites.data]);
  const months = useMemo(() => (data ? wagesByMonth(data, fy) : []), [data, fy]);
  const max = Math.max(1, ...months.map((m) => m.wages + m.advances));
  const fyTotal = months.reduce((s, m) => s + m.wages, 0);
  const fyAdv = months.reduce((s, m) => s + m.advances, 0);

  const spec: ReportSpec | null = useMemo(() => {
    if (!data || !open) return null;
    const cur = getMondayAndSundayOfWeek();
    switch (open) {
      case 'painter-weekly': return painterWeekly(data, week.monday, week.sunday, formatWeekLabel(week.monday, week.sunday));
      case 'balances': return painterBalances(data, cur.monday, cur.sunday);
      case 'site-profit': return siteProfit(data);
      case 'material-overrun': return materialOverrun(data);
      case 'payment-modes': return paymentModes(data, fy);
      case 'casual-work': return casualWork(data, fy);
    }
  }, [data, open, fy, week]);

  if (!can(ws.role, 'profitability.view')) {
    return <View style={{ flex: 1, backgroundColor: colors.canvas }}><NavBar title="Reports" /><EmptyState title="Reports are for the business owner" /></View>;
  }
  const refreshing = today.isRefetching || ledger.isRefetching;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar transparent />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { today.refetch(); ledger.refetch(); sites.refetch(); }} />}>
        <AppText variant="largeTitle" accessibilityRole="header">Reports</AppText>
        <Segmented label="Financial year" value={String(fy)} onChange={(v) => setFy(Number(v))}
          options={[thisFy - 1, thisFy].map((y) => ({ value: String(y), label: `FY ${y}-${String(y + 1).slice(2)}` }))} />

        {!data ? (today.isError || ledger.isError ? <Banner>Couldn't load. Pull down to try again.</Banner> : <ListSkeleton figures={2} />) : (
          <>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <AppText variant="label">Wages paid by month</AppText>
                <AppText style={{ fontFamily: font.semibold, fontSize: 15 }}>{rs(fyTotal)}</AppText>
              </View>
              <View accessible accessibilityLabel={`Wages paid by month. ${months.filter((m) => m.wages).map((m) => `${m.label} ${rs(m.wages)}`).join(', ') || 'None yet'}`}
                style={{ flexDirection: 'row', alignItems: 'flex-end', height: 140, gap: 4, marginTop: 12 }}>
                {months.map((m) => (
                  <View key={m.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                    {m.wages + m.advances > 0 ? <AppText style={{ fontSize: 9, color: colors.ink3 }}>{short(m.wages + m.advances)}</AppText> : null}
                    <View style={{ width: '70%', height: Math.max(2, (110 * (m.wages + m.advances)) / max), borderRadius: 3, overflow: 'hidden', backgroundColor: colors.wash2 }}>
                      <View style={{ flex: m.advances, backgroundColor: colors.accWash }} />
                      <View style={{ flex: m.wages, backgroundColor: colors.acc }} />
                    </View>
                    <AppText style={{ fontSize: 10, color: colors.ink3 }}>{m.label.slice(0, 1)}</AppText>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
                <Legend color={colors.acc} text="Wages" />
                <Legend color={colors.accWash} text={`Advances ${rs(fyAdv)}`} />
              </View>
            </Card>

            <SectionTitle title="Reports" />
            <ListGroup>
              {REPORTS.map((r) => <ListRow key={r.id} title={r.title} subtitle={r.sub} chevron onPress={() => setOpen(r.id)} />)}
            </ListGroup>
            <AppText variant="caption">Each report opens as a PDF to print or send, or a CSV for Excel.</AppText>
          </>
        )}
      </ScrollView>

      <Sheet visible={!!spec} onClose={() => setOpen(null)} title={spec?.title}>
        {spec ? <ReportPreview spec={spec} business={biz}
          week={open === 'painter-weekly' ? { label: formatWeekLabel(week.monday, week.sunday), prev: () => setWeek(getPreviousWeek(week.monday)), next: () => setWeek(getNextWeek(week.monday)) } : undefined} /> : null}
      </Sheet>
    </View>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} /><AppText variant="caption">{text}</AppText></View>;
}

function ReportPreview({ spec, business, week }: { spec: ReportSpec; business: Business; week?: { label: string; prev: () => void; next: () => void } }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const t = spec.tables[0];
  const run = async (kind: 'pdf' | 'csv') => {
    setBusy(kind); setErr(null);
    try {
      if (kind === 'pdf') await shareHtmlAsPdf(reportHtml(spec, business), spec.title);
      else await shareTextFile(reportCsv(spec), `${spec.fileName}.csv`, 'text/csv');
    } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  return (
    <View style={{ gap: 12 }}>
      {week ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={week.prev} accessibilityRole="button" accessibilityLabel="Previous week" style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}><AppText tone="acc" style={{ fontSize: 20 }}>‹</AppText></Pressable>
          <AppText style={{ fontFamily: font.semibold }}>{week.label}</AppText>
          <Pressable onPress={week.next} accessibilityRole="button" accessibilityLabel="Next week" style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'flex-end' }}><AppText tone="acc" style={{ fontSize: 20 }}>›</AppText></Pressable>
        </View>
      ) : spec.subtitle ? <AppText variant="caption">{spec.subtitle}</AppText> : null}
      {spec.summary?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {spec.summary.map((s) => (
            <View key={s.label} style={{ flexGrow: 1, minWidth: '45%', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10 }}>
              <AppText variant="caption">{s.label}</AppText>
              <AppText tone={s.tone === 'bad' ? 'bad' : s.tone === 'good' ? 'ok' : 'ink'} style={{ fontFamily: font.semibold, fontSize: 16 }}>{s.value}</AppText>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ maxHeight: 260 }}>
        <ScrollView nestedScrollEnabled>
          {t.rows.length > 0 ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 4 }}>
              <AppText variant="caption">{t.columns[0].header}</AppText>
              <AppText variant="caption">{t.columns[t.previewColumn ?? [...t.columns.keys()].reverse().find((k) => t.columns[k].format === 'money') ?? t.columns.length - 1].header}</AppText>
            </View>
          ) : null}
          {t.rows.length === 0 ? <AppText variant="caption">{t.emptyText}</AppText> : t.rows.slice(0, 40).map((r, i) => {
            const lastMoney = t.previewColumn ?? [...t.columns.keys()].reverse().find((k) => t.columns[k].format === 'money');
            return (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.rowLine }}>
                <AppText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{String(t.columns[0].format === 'date' ? `${r[0]} · ${r[1]}` : r[0])}</AppText>
                {lastMoney !== undefined ? <AppText style={{ fontSize: 14, fontFamily: font.medium }}>{rs(Number(r[lastMoney] ?? 0))}</AppText> : <AppText style={{ fontSize: 14 }}>{String(r[r.length - 1] ?? '')}</AppText>}
              </View>
            );
          })}
          {t.rows.length > 40 ? <AppText variant="caption" style={{ marginTop: 6 }}>+ {t.rows.length - 40} more in the PDF</AppText> : null}
        </ScrollView>
      </View>
      {err ? <Banner>{err}</Banner> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={busy === 'pdf' ? 'Making PDF…' : 'Share PDF'} icon="share" style={{ flex: 1 }} disabled={!!busy} onPress={() => run('pdf')} />
        <Button title={busy === 'csv' ? 'Making CSV…' : 'CSV'} variant="secondary" disabled={!!busy} onPress={() => run('csv')} />
      </View>
    </View>
  );
}
