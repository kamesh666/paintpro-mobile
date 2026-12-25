import { useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { useWorkspace } from '@/auth/AuthProvider';
import { useAttendanceSheet } from '@/data/repositories/attendanceSheetRepo';
import { useLabours } from '@/data/repositories/fieldRepos';
import { shareHtmlAsPdf } from '@/data/repositories/payRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Banner, NavBar } from '@/components/Chrome';
import { FilterChips, Segmented } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { ListSkeleton } from '@/components/Skeleton';
import { Chip, EmptyState } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { checkinLine, type CheckinRow } from '@/features/attendance/checkins';
import {
  buildSheet, checkinFor, describeEvent, filterSheet, fmtShift, movePeriod, periodRange, sheetHtml, sheetTotals, whenLabel, whoLabel,
  type HistoryRow, type Period, type SheetFilter, type SheetLine,
} from '@/features/attendance/sheet';
import { useBusiness } from '@/features/business/useBusiness';
import { mapsLink } from '@/features/sites/location';
import { useTheme } from '@/theme/ThemeProvider';

const FILTERS: { value: SheetFilter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'supervisor', label: 'By supervisor' }, { value: 'owner', label: 'By owner' },
  { value: 'changed', label: 'Changed' }, { value: 'removed', label: 'Removed' },
];
const ALL = 'all';
const VERB = { added: 'Marked', changed: 'Changed', removed: 'Removed' } as const;
const roleTone = (h: HistoryRow) => (h.changed_by_role === 'Supervisor' ? 'warn' : h.changed_by_role === 'System' ? 'mute' : 'acc') as 'warn' | 'mute' | 'acc';

/** Every attendance entry with who marked it, who changed it, and when. Contractor only. */
export default function AttendanceSheetScreen() {
  const ws = useWorkspace();
  const toast = useToast();
  const { colors } = useTheme();
  const business = useBusiness();
  const [period, setPeriod] = useState<Period>('week');
  const [at, setAt] = useState(() => new Date());
  const [filter, setFilter] = useState<SheetFilter>('all');
  const [siteId, setSiteId] = useState<string>(ALL);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const range = periodRange(period, at);
  const atEnd = range.to >= format(new Date(), 'yyyy-MM-dd');
  const q = useAttendanceSheet(range.from, range.to);
  const labours = useLabours();
  const sites = useSites();
  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const lines = useMemo(
    () => buildSheet(q.data?.rows ?? [], q.data?.history ?? [], new Map((labours.data ?? []).map((l) => [l.id, l.name])), siteName),
    [q.data, labours.data, siteName],
  );
  // Projects in this period; the chosen one stays listed when it has no entries here.
  const siteOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of lines) if (l.siteId) m.set(l.siteId, l.place);
    if (siteId !== ALL && !m.has(siteId)) m.set(siteId, siteName.get(siteId) ?? 'Project');
    return [{ value: ALL, label: 'All projects' }, ...[...m].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))];
  }, [lines, siteId, siteName]);
  const shown = useMemo(() => filterSheet(lines, filter, siteId === ALL ? null : siteId), [lines, filter, siteId]);
  const sections = useMemo(() => {
    const m = new Map<string, SheetLine[]>();
    for (const l of shown) { const d = m.get(l.date); if (d) d.push(l); else m.set(l.date, [l]); }
    return [...m].map(([date, data]) => ({ date, data }));
  }, [shown]);
  const totals = sheetTotals(shown);
  const open = openKey ? lines.find((l) => l.key === openKey) ?? null : null;

  if (ws.role !== 'Contractor') return <Redirect href="/today" />;

  const share = async () => {
    setSharing(true);
    try {
      const scope = [FILTERS.find((f) => f.value === filter)?.label, siteOptions.find((s) => s.value === siteId)?.label].join(', ');
      await shareHtmlAsPdf(sheetHtml(shown, { business, periodLabel: range.label, scope }), `Attendance sheet ${range.from}`);
    } catch (e) { toast.error('Couldn’t make the PDF', (e as Error).message); }
    setSharing(false);
  };
  const map = (c: CheckinRow) => {
    if (c.latitude == null || c.longitude == null) return;
    Linking.openURL(mapsLink({ lat: c.latitude, lng: c.longitude })).catch(() => toast.error('Couldn’t open Maps'));
  };

  const step = (by: 1 | -1) => (
    <Pressable onPress={() => setAt((d) => movePeriod(period, d, by))} disabled={by === 1 && atEnd} accessibilityRole="button"
      accessibilityLabel={`${by === 1 ? 'Next' : 'Previous'} ${period}`} style={[styles.step, by === 1 && atEnd && { opacity: 0.3 }]}>
      <Icon name={by === 1 ? 'chevronRight' : 'back'} size={20} color={colors.ink2} strokeWidth={2} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar title="Attendance sheet" right={<Button title="Share" variant="secondary" compact loading={sharing} disabled={shown.length === 0} onPress={share} />} />
      <SectionList
        sections={sections}
        keyExtractor={(l) => l.key}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 40 }}
        initialNumToRender={15}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingTop: 8, paddingBottom: 4 }}>
            <Segmented label="Period" value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
            <View style={styles.period}>
              {step(-1)}
              <AppText variant="bodyMedium" accessibilityLiveRegion="polite">{range.label}</AppText>
              {step(1)}
            </View>
            <FilterChips label="Who" value={filter} onChange={setFilter} options={FILTERS} />
            {siteOptions.length > 2 || siteId !== ALL ? <FilterChips label="Project" value={siteId} onChange={setSiteId} options={siteOptions} /> : null}
            {q.data && q.data.history === null ? (
              <Banner>Who marked each entry isn’t being recorded yet. It needs a one-time database update.</Banner>
            ) : null}
            {q.isError && q.data ? <Banner>Couldn’t refresh. Showing what this phone last loaded.</Banner> : null}
            {q.data ? (
              <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
                {`${totals.entries} ${totals.entries === 1 ? 'entry' : 'entries'} · ${fmtShift(totals.shifts)} · ${formatINR(totals.wages)}${totals.changed ? ` · ${totals.changed} changed` : ''}${totals.removed ? ` · ${totals.removed} removed` : ''}`}
              </AppText>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          q.isPending ? <ListSkeleton rows={6} label="Loading attendance" />
            : q.isError ? <EmptyState title="Couldn’t load the sheet" body="Check your internet, then pull down to try again." />
              : <EmptyState title={lines.length ? 'Nothing matches' : 'No attendance'} body={lines.length ? 'Try another filter or project.' : `Nothing marked for ${range.label}.`} />
        }
        renderSectionHeader={({ section }) => (
          <AppText variant="section" accessibilityRole="header" style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 }}>{format(parseISO(section.date), 'EEE d MMM')}</AppText>
        )}
        renderItem={({ item }) => <Line line={item} recorded={q.data?.history != null} onPress={() => setOpenKey(item.key)} />}
      />

      <Sheet visible={!!open} onClose={() => setOpenKey(null)} title={open?.name} scroll>
        {open ? (
          <View style={{ gap: 16 }}>
            <View style={{ gap: 2 }}>
              <AppText variant="bodyMedium">{`${open.place} · ${format(parseISO(open.date), 'EEE d MMM yyyy')}`}</AppText>
              <AppText variant="caption">{open.removed ? 'Removed from attendance' : `${fmtShift(open.shifts)} · ${formatINR(open.wage)}`}</AppText>
              {open.stage ? <AppText variant="caption">{`Stage: ${open.stage}`}</AppText> : null}
              {open.notes ? <AppText variant="caption">{`Note: ${open.notes}`}</AppText> : null}
            </View>
            {!open.marked ? (
              <AppText variant="caption">Who first marked this wasn’t recorded.</AppText>
            ) : null}
            {open.events.map((e) => {
              const c = checkinFor(e, q.data?.checkins ?? []);
              return (
                <View key={e.id} style={[styles.event, { borderLeftColor: colors.line2 }]}>
                  <View style={styles.eventTop}>
                    <AppText variant="bodyMedium" style={{ flexShrink: 1 }}>{`${VERB[e.action]} by ${e.changed_by_name ?? (e.changed_by_role === 'System' ? 'the system' : 'someone')}`}</AppText>
                    {e.changed_by_role !== 'System' ? <Chip label={e.changed_by_role} tone={roleTone(e)} /> : null}
                  </View>
                  <AppText variant="caption">{`${format(parseISO(e.changed_at), 'EEE d MMM, h:mm a')}${e.source ? ` · ${e.source === 'app' ? 'Phone app' : 'Web'}` : ''}`}</AppText>
                  {describeEvent(e, siteName).map((t) => <AppText key={t}>{t}</AppText>)}
                  {c ? (
                    <Pressable onPress={() => map(c)} disabled={c.latitude == null} accessibilityRole="link" hitSlop={8}>
                      <AppText variant="caption" tone={c.latitude == null ? 'ink3' : 'acc'}>{checkinLine(c)}</AppText>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {open.events.length ? <AppText variant="caption">Times are when the entry reached the server. Entries saved offline show the time the phone reconnected.</AppText> : null}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function Line({ line: l, recorded, onPress }: { line: SheetLine; recorded: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const marked = l.marked ? `Marked by ${whoLabel(l.marked)}, ${whenLabel(l.marked.changed_at, l.date)}` : recorded ? 'Marked by: not recorded' : null;
  const updated = l.updated ? `${l.updated.action === 'added' ? 'Marked again' : VERB[l.updated.action]} by ${whoLabel(l.updated)}, ${whenLabel(l.updated.changed_at, l.date)}` : null;
  const detail = `${l.place} · ${fmtShift(l.shifts)} · ${formatINR(l.wage)}`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[l.name, l.removed ? 'removed' : null, detail, marked, updated].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.line, { backgroundColor: colors.surface, boxShadow: colors.shadow, opacity: pressed ? 0.7 : 1 }]}>
      <View style={styles.eventTop}>
        <AppText variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{l.name}</AppText>
        {l.removed ? <Chip label="Removed" tone="bad" /> : l.updated ? <Chip label="Changed" tone="warn" /> : null}
      </View>
      <AppText variant="caption" style={l.removed ? { textDecorationLine: 'line-through' } : undefined}>{detail}</AppText>
      {marked ? <AppText variant="caption" tone={l.marked ? 'ink2' : 'ink3'}>{marked}</AppText> : null}
      {updated ? <AppText variant="caption" tone="ink2">{updated}</AppText> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  line: { marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 22, gap: 3 },
  event: { borderLeftWidth: 2, paddingLeft: 12, gap: 4 },
  eventTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
