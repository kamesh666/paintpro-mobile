import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addDays, format, isAfter, startOfDay, startOfWeek, subDays } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { useSites } from '@/data/repositories/sitesRepo';
import { useAttendanceDay, useCrewDay, useLabours, useSaveAttendanceDay } from '@/data/repositories/fieldRepos';
import { useSiteLedger } from '@/data/repositories/siteRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { Banner, ScreenHeader, SyncBadge } from '@/components/Chrome';
import { Card, Chip, EmptyState } from '@/components/Surfaces';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { useAbsences } from '@/features/attendance/absences';
import { DayStrip, ShiftChips } from '@/features/attendance/components';
import {
  absentIdsOf, activePainters, buildDrafts, calcWage, clearMark, copyInto, isDirty, isUnmarked, markRest, setCustomWage, setDefaultPlace, setNotes,
  setShift, setSite, setStage, summary, undoMarkRest,
  type Drafts, type LabourRow, type Shift, type Target,
} from '@/features/attendance/register';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { useRecordCheckin } from '@/data/repositories/checkinRepos';
import { fmtDistance } from '@/features/sites/location';

const iso = (d: Date) => format(d, 'yyyy-MM-dd');
const fmtShifts = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export default function AttendanceScreen() {
  const toast = useToast();
  const ws = useWorkspace();
  const { colors } = useTheme();
  const sync = useSync();
  const params = useLocalSearchParams<{ site?: string; at?: string }>();

  const [day, setDay] = useState(() => startOfDay(new Date()));
  const date = iso(day);
  const weekStart = startOfWeek(day, { weekStartsOn: 1 });

  const sites = useSites();
  const labours = useLabours();
  const saved = useAttendanceDay(date);
  const crew = useCrewDay(date);
  const yesterday = useAttendanceDay(iso(subDays(day, 1)));
  const save = useSaveAttendanceDay(date);
  const recordCheckin = useRecordCheckin();
  const { absentIds, saveAbsences } = useAbsences(date);

  const ledger = useSiteLedger();
  const ongoing = useMemo(() => (sites.data ?? []).filter((s) => s.status === 'Ongoing'), [sites.data]);
  // Work stages per site (site_stages), for the per-painter stage picker, like the web.
  const stagesBySite = useMemo(() => {
    const m = new Map<string, { id: string; name: string; order_index: number }[]>();
    for (const st of ledger.data?.stages ?? []) {
      const list = m.get(st.site_id) ?? [];
      list.push(st);
      m.set(st.site_id, list);
    }
    m.forEach((l) => l.sort((a, b) => a.order_index - b.order_index));
    return m;
  }, [ledger.data]);
  const stageName = useMemo(() => new Map((ledger.data?.stages ?? []).map((st) => [st.id, `${st.order_index}. ${st.name}`])), [ledger.data]);
  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const [target, setTarget] = useState<Target | null>(null);
  useEffect(() => {
    if (target || !sites.data) return;
    const wanted = params.site && ongoing.find((s) => s.id === params.site);
    setTarget(wanted ? { kind: 'site', siteId: wanted.id } : ongoing[0] ? { kind: 'site', siteId: ongoing[0].id } : { kind: 'casual' });
  }, [ongoing, params.site, sites.data, target]);
  // This tab stays open, so "Mark attendance" on another project has to switch to that project.
  const [askedAt, setAskedAt] = useState(params.at);
  if (params.at !== askedAt) {
    setAskedAt(params.at);
    if (ongoing.some((s) => s.id === params.site)) setTarget({ kind: 'site', siteId: params.site! });
  }

  const painters = useMemo(() => activePainters(labours.data ?? []), [labours.data]);
  const labourById = useMemo(() => new Map(painters.map((l) => [l.id, l])), [painters]);

  // Drafts follow the saved day until the user edits; after that only a save or a
  // date change replaces them, so a background refetch never wipes their taps.
  const [drafts, setDrafts] = useState<Drafts>({});
  const editing = useRef(false);
  useEffect(() => {
    if (!labours.data || !saved.data || !target) return;
    if (editing.current) return;
    setDrafts(buildDrafts(labours.data, saved.data, target, absentIds));
  }, [labours.data, saved.data, target, date, absentIds]);

  const dirty = isDirty(drafts, date);
  const totals = summary(drafts);

  const [pickSite, setPickSite] = useState(false);
  const [editRow, setEditRow] = useState<LabourRow | null>(null);
  const [placeRow, setPlaceRow] = useState<LabourRow | null>(null);
  const [offlineSheet, setOfflineSheet] = useState<{ present: number; shifts: number; wages: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Set while the notice is about "mark the rest", so it can be undone.
  const [undoRest, setUndoRest] = useState<{ before: Drafts; after: Drafts } | null>(null);
  const say = (text: string | null, undo: { before: Drafts; after: Drafts } | null = null) => { setNotice(text); setUndoRest(undo); };

  const edit = useCallback((fn: (d: Drafts) => Drafts) => {
    editing.current = true;
    setDrafts(fn);
  }, []);

  const changeDay = (d: Date) => {
    if (isAfter(startOfDay(d), startOfDay(new Date()))) return;
    const go = () => {
      editing.current = false;
      say(null);
      setDay(startOfDay(d));
    };
    if (!dirty) return go();
    Alert.alert('Discard changes?', `You haven't saved ${format(day, 'EEEE')}'s attendance.`, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: go },
    ]);
  };

  const onShift = useCallback((labour: LabourRow, s: Shift) => {
    Haptics.selectionAsync().catch(() => {});
    // Tapping ✕ again takes it off, back to not marked.
    edit((d) => (s === 0 && d[labour.id]?.absent ? clearMark(d, labour.id) : setShift(d, labour, s)));
  }, [edit]);

  const copy = (source: 'plan' | 'yesterday') => {
    const rows = source === 'plan' ? crew.data : yesterday.data;
    if (!rows) return say(source === 'plan' ? 'Crew plan not loaded yet.' : 'Yesterday not loaded yet.');
    const r = copyInto(drafts, painters, rows, new Set(ongoing.map((x) => x.id)));
    if (r.copied > 0) edit(() => r.drafts);
    const from = source === 'plan' ? 'the crew plan' : 'yesterday';
    say(r.copied > 0
      ? `Copied ${r.copied} ${r.copied === 1 ? 'painter' : 'painters'} from ${from}. Check, then save.`
      : `Nothing new to copy from ${from}.`);
  };

  const markEveryoneLeft = () => {
    const r = markRest(drafts, painters, 1);
    if (r.marked === 0) return;
    Haptics.selectionAsync().catch(() => {});
    edit(() => r.drafts);
    say(`Marked ${r.marked} ${r.marked === 1 ? 'painter' : 'painters'} for 1 shift. Change anyone who differs, then save.`, { before: drafts, after: r.drafts });
  };

  const onSave = async () => {
    try {
      const r = await save.mutateAsync(drafts);
      editing.current = false;
      saveAbsences(absentIdsOf(drafts));
      // Where it was marked from: in the background, so saving never waits on GPS.
      recordCheckin(date, r.ops.flatMap((o) => (o.op === 'upsert' ? [o.row] : []))).then((res) => {
        const away = res?.find((c) => c.status === 'away');
        if (away) toast.info(`Marked ${fmtDistance(away.distance_m ?? 0)} from ${away.siteName}`, 'Saved. Your location is shared with the contractor.');
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (r.queuedWhileOffline) setOfflineSheet(totals);
      else say(`Saved ${format(day, 'EEEE')}.${totals.unmarked ? ` ${totals.unmarked} not marked.` : ''}`);
    } catch (e) {
      toast.error("Couldn't save", e instanceof Error ? e.message : 'Try again.');
    }
  };

  const targetLabel = !target ? '…' : target.kind === 'casual' ? 'Casual work' : siteName.get(target.siteId) ?? 'Site';
  const placeLabel = (siteId: string | null, stageId: string | null) =>
    siteId === null ? 'Casual work' : `${siteName.get(siteId) ?? 'Site'}${stageId && stageName.get(stageId) ? ` · ${stageName.get(stageId)}` : ''}`;

  const renderRow = useCallback(({ item: l }: { item: LabourRow }) => {
    const d = drafts[l.id];
    if (!d) return null;
    const sub = `${l.role} · ${formatINR(d.shift > 0 ? d.wage : l.daily_wage)}${d.customWage ? ' (edited)' : ''}${d.notes ? ' · note' : ''}`;
    const place = placeLabel(d.siteId, d.stageId);
    const unmarked = isUnmarked(d);
    return (
      <View style={[styles.rowWrap, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
        <View style={styles.row}>
          <Pressable style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }} onPress={() => setEditRow(l)}
            accessibilityRole="button" accessibilityLabel={`${l.name}, ${unmarked ? 'not marked, ' : d.absent ? 'absent, ' : ''}${sub}. Edit wage or note`}>
            <AppText variant="bodyMedium" numberOfLines={2}>{l.name}</AppText>
            <AppText variant="caption" numberOfLines={1}>{sub}</AppText>
          </Pressable>
          {unmarked ? <Chip label="Not marked" /> : d.absent ? <Chip label="Absent" tone="bad" /> : null}
        </View>
        <ShiftChips name={l.name} value={unmarked ? null : d.shift} onChange={(s) => onShift(l, s)} />
        {d.shift > 0 ? (
          <Pressable onPress={() => setPlaceRow(l)} accessibilityRole="button" accessibilityLabel={`${l.name} works at ${place}. Change site or work stage`}
            style={[styles.place, { backgroundColor: colors.wash, borderColor: colors.line }]}>
            <Icon name="sites" size={15} color={colors.ink2} strokeWidth={2} />
            <AppText numberOfLines={1} style={{ flex: 1, fontSize: 13, color: colors.ink2 }}>{place}</AppText>
            <Icon name="chevronDown" size={14} color={colors.ink3} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colors, drafts, onShift, siteName, stageName]);

  const loading = labours.isPending || saved.isPending || sites.isPending;
  const loadError = labours.error || saved.error;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader subtitle={`Week of ${format(weekStart, 'd MMM')}`} title="Attendance" right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {ws.role === 'Contractor' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Attendance sheet: who marked and changed entries" onPress={() => router.push('/more/attendance-sheet')} style={styles.weekBtn}>
              <Icon name="doc" size={22} color={colors.accInk} strokeWidth={2} />
            </Pressable>
          ) : null}
          <SyncBadge />
        </View>
      } />

      <View style={styles.weekRow}>
        <Pressable onPress={() => changeDay(subDays(weekStart, 7))} accessibilityRole="button" accessibilityLabel="Previous week" style={styles.weekBtn}>
          <Icon name="back" color={colors.ink2} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <DayStrip weekStart={weekStart} selected={day} onSelect={changeDay} />
        </View>
        <Pressable onPress={() => changeDay(addDays(weekStart, 7))} disabled={isAfter(addDays(weekStart, 7), new Date())}
          accessibilityRole="button" accessibilityLabel="Next week" style={[styles.weekBtn, isAfter(addDays(weekStart, 7), new Date()) && { opacity: 0.3 }]}>
          <Icon name="chevronRight" color={colors.ink2} strokeWidth={2} />
        </Pressable>
      </View>

      <View style={styles.tools}>
        <Pressable onPress={() => setPickSite(true)} accessibilityRole="button" accessibilityLabel={`New marks go to ${targetLabel}. Change`}
          style={[styles.picker, { backgroundColor: colors.surface, borderColor: colors.line2 }]}>
          <View style={{ flex: 1 }}>
            <AppText style={{ fontSize: 11, lineHeight: 13, color: colors.ink3 }}>New marks go to</AppText>
            <AppText variant="bodyMedium" numberOfLines={1}>{targetLabel}</AppText>
          </View>
          <Icon name="chevronDown" size={16} color={colors.ink} strokeWidth={2} />
        </Pressable>
        <Button title="Copy plan" variant="secondary" compact onPress={() => copy('plan')} style={{ minHeight: 40 }} />
        <Button title="Yesterday" variant="secondary" compact onPress={() => copy('yesterday')} style={{ minHeight: 40 }} />
      </View>
      {painters.length > 0 && totals.unmarked > 0 ? (
        <Button title={totals.unmarked === painters.length ? `Mark all ${totals.unmarked} for 1 shift` : `Mark the ${totals.unmarked} left for 1 shift`} variant="secondary" compact
          accessibilityHint={`They go to ${targetLabel}. Painters already marked don't change.`} onPress={markEveryoneLeft} style={styles.markRest} />
      ) : null}
      {notice ? (
        <View style={{ paddingBottom: 8 }}>
          <Banner>{notice}</Banner>
          {undoRest ? (
            <Button title="Undo" variant="ghost" compact accessibilityHint="Painters you changed since stay as they are"
              onPress={() => { edit((d) => undoMarkRest(d, undoRest.before, undoRest.after)); say(null); }} style={styles.undo} />
          ) : null}
        </View>
      ) : null}

      {loading && !labours.data ? (
        <ListSkeleton rows={7} label="Loading painters" />
      ) : loadError && !labours.data ? (
        <EmptyState title="Couldn't load painters" body="You're offline and nothing is saved on this phone yet. Connect once to load the list." />
      ) : painters.length === 0 ? (
        <EmptyState title="No painters yet" body="Add painters first (More → Painters, or the web app)." />
      ) : (
        <FlatList
          data={painters}
          keyExtractor={(l) => l.id}
          renderItem={renderRow}
          extraData={drafts}
          style={{ flex: 1 }}
          contentContainerStyle={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }}
          initialNumToRender={20}
        />
      )}

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <View style={{ flex: 1 }} accessible accessibilityLabel={`${totals.present} present at ${totals.places} ${totals.places === 1 ? 'place' : 'places'}, ${totals.shifts} shifts, wages ${formatINR(totals.wages)}${totals.unmarked ? `, ${totals.unmarked} left to mark` : ''}`}>
          <AppText variant="title3"><AppText variant="title3" numeric>{totals.present}</AppText> present · <AppText variant="title3" numeric>{fmtShifts(totals.shifts)}</AppText> shifts</AppText>
          <AppText variant="caption">Wages <AppText variant="caption" numeric style={{ fontFamily: font.semibold, color: colors.ink }}>{formatINR(totals.wages)}</AppText>
            {totals.places > 1 ? ` · ${totals.places} sites` : ''}{totals.unmarked ? ` · ${totals.unmarked} left to mark` : ''}</AppText>
        </View>
        <Button title={dirty || totals.unmarked === painters.length ? 'Save day' : 'Saved'} onPress={onSave} loading={save.isPending} disabled={!dirty} />
      </View>

      <Sheet scroll visible={pickSite} onClose={() => setPickSite(false)} title="New marks go to">
        <View style={{ gap: 2 }}>
          {[...ongoing.map((s) => ({ t: { kind: 'site', siteId: s.id } as Target, label: s.site_name, sub: s.client_name })),
            { t: { kind: 'casual' } as Target, label: 'Casual work', sub: 'Not billed to a site' }].map(({ t, label, sub }) => {
            const on = target && JSON.stringify(t) === JSON.stringify(target);
            return (
              <Pressable key={label + (t.kind === 'site' ? t.siteId : '')} accessibilityRole="radio" accessibilityState={{ selected: !!on }}
                onPress={() => {
                  setTarget(t);
                  if (editing.current) setDrafts((d) => setDefaultPlace(d, t));
                  setPickSite(false); say(null);
                }}
                style={[styles.option, on && { backgroundColor: colors.accWash }]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyMedium" style={on ? { color: colors.accWashInk } : undefined}>{label}</AppText>
                  <AppText variant="caption">{sub}</AppText>
                </View>
                {on ? <Icon name="check" color={colors.accWashInk} strokeWidth={2.2} /> : null}
              </Pressable>
            );
          })}
          {ongoing.length === 0 ? <AppText variant="caption">No ongoing sites you can see.</AppText> : null}
          <AppText variant="caption" style={{ marginTop: 6 }}>Painters you mark get this site. Change any painter's site or work stage on their row.</AppText>
        </View>
      </Sheet>

      <PlaceSheet labour={placeRow} draft={placeRow ? drafts[placeRow.id] : undefined} sites={ongoing} stagesBySite={stagesBySite}
        onClose={() => setPlaceRow(null)}
        onSite={(id, site) => edit((d) => setSite(d, id, site))}
        onStage={(id, stage) => edit((d) => setStage(d, id, stage))} />

      <RowSheet labour={editRow} drafts={drafts} onClose={() => setEditRow(null)}
        onWage={(id, wage, daily) => edit((d) => setCustomWage(d, id, wage, daily))}
        onNotes={(id, n) => edit((d) => setNotes(d, id, n))} />

      <Sheet scroll visible={!!offlineSheet} onClose={() => setOfflineSheet(null)}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View style={[styles.offIcon, { backgroundColor: colors.chipWarnBg }]}>
            <Icon name="offline" size={20} color={colors.warnText} strokeWidth={2} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="title2" accessibilityRole="header">Saved on this phone</AppText>
            <AppText variant="caption" style={{ fontSize: 14, lineHeight: 20, marginTop: 2 }}>
              No internet right now. {format(day, 'EEEE')}'s attendance will upload by itself when you're back online.
            </AppText>
          </View>
        </View>
        {offlineSheet ? (
          <Card padded style={{ marginHorizontal: 0, paddingVertical: 4 }}>
            {[['Painters marked', String(offlineSheet.present)], ['Shifts', fmtShifts(offlineSheet.shifts)], ['Wages', formatINR(offlineSheet.wages)],
              ['Waiting to sync', `${sync.pending} ${sync.pending === 1 ? 'item' : 'items'}`]].map(([k, v], i, a) => (
              <View key={k} style={[styles.kv, i < a.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.rowLine }]}>
                <AppText tone="ink2" style={{ fontSize: 14 }}>{k}</AppText>
                <AppText numeric style={{ fontSize: 14, fontFamily: font.semibold }}>{v}</AppText>
              </View>
            ))}
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="See sync queue" variant="secondary" style={{ flex: 1 }} onPress={() => { setOfflineSheet(null); router.push('/more/settings'); }} />
          <Button title="Done" style={{ flex: 1 }} onPress={() => setOfflineSheet(null)} />
        </View>
      </Sheet>
    </View>
  );
}

/** One painter's site and work stage (web: the Site and Work stage selects on each row). */
function PlaceSheet({ labour, draft, sites, stagesBySite, onClose, onSite, onStage }: {
  labour: LabourRow | null; draft: Drafts[string] | undefined;
  sites: { id: string; site_name: string; client_name: string | null }[];
  stagesBySite: Map<string, { id: string; name: string; order_index: number }[]>;
  onClose: () => void; onSite: (labourId: string, siteId: string | null) => void; onStage: (labourId: string, stageId: string | null) => void;
}) {
  const { colors } = useTheme();
  if (!labour || !draft) return <Sheet visible={false} onClose={onClose}><View /></Sheet>;
  const stages = draft.siteId ? stagesBySite.get(draft.siteId) ?? [] : [];
  const opt = (key: string, label: string, sub: string | null, on: boolean, onPress: () => void) => (
    <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress}
      style={[styles.option, { minHeight: 48 }, on && { backgroundColor: colors.accWash }]}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyMedium" style={on ? { color: colors.accWashInk } : undefined}>{label}</AppText>
        {sub ? <AppText variant="caption">{sub}</AppText> : null}
      </View>
      {on ? <Icon name="check" color={colors.accWashInk} strokeWidth={2.2} /> : null}
    </Pressable>
  );
  return (
    <Sheet visible onClose={onClose} title={labour.name}>
      <ScrollView style={{ maxHeight: 460 }}>
        <AppText variant="label" style={{ marginBottom: 4 }}>Site</AppText>
        {sites.map((s) => opt(s.id, s.site_name, s.client_name, draft.siteId === s.id, () => onSite(labour.id, s.id)))}
        {opt('casual', 'Casual work', 'Not billed to a site', draft.siteId === null, () => onSite(labour.id, null))}
        {stages.length ? (
          <>
            <AppText variant="label" style={{ marginTop: 14, marginBottom: 4 }}>Work stage</AppText>
            {opt('general', 'General work', null, draft.stageId === null, () => onStage(labour.id, null))}
            {stages.map((st) => opt(st.id, `${st.order_index}. ${st.name}`, null, draft.stageId === st.id, () => onStage(labour.id, st.id)))}
          </>
        ) : null}
      </ScrollView>
      <Button title="Done" onPress={onClose} />
    </Sheet>
  );
}

function RowSheet({ labour, drafts, onClose, onWage, onNotes }: {
  labour: LabourRow | null; drafts: Drafts; onClose: () => void;
  onWage: (id: string, wage: number | null, daily: number) => void; onNotes: (id: string, notes: string) => void;
}) {
  const toast = useToast();
  const d = labour ? drafts[labour.id] : null;
  const [wage, setWage] = useState('');
  const [notes, setNotesText] = useState('');
  useEffect(() => {
    if (d && labour) {
      setWage(d.customWage ? String(d.wage) : '');
      setNotesText(d.notes);
    }
  }, [labour?.id]);

  if (!labour || !d) return <Sheet visible={false} onClose={onClose}><View /></Sheet>;
  const standard = calcWage(labour.daily_wage, d.shift || 1);
  const apply = () => {
    const n = wage.trim() === '' ? null : Number(wage);
    if (n !== null && (!Number.isFinite(n) || n < 0)) return toast.error('Enter a valid amount');
    onWage(labour.id, n, labour.daily_wage);
    onNotes(labour.id, notes);
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={labour.name}>
      <AppText variant="caption">{labour.role} · daily wage {formatINR(labour.daily_wage)}</AppText>
      <Field label="Wage for the day" value={wage} onChangeText={setWage} keyboardType="number-pad"
        placeholder={`${standard} (standard for ${d.shift || 1} shift)`} hint="Leave empty to use the standard wage." />
      <Field label="Note" value={notes} onChangeText={setNotesText} placeholder="Optional" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
        <Button title="Apply" style={{ flex: 1 }} onPress={apply} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  weekRow: { flexDirection: 'row', alignItems: 'center' },
  weekBtn: { width: 32, height: 58, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  picker: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12, borderRadius: 22, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 4 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  markRest: { marginHorizontal: 16, marginBottom: 10, minHeight: 44 },
  undo: { alignSelf: 'flex-end', marginRight: 16, minHeight: 44 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: 56, borderRadius: radius.control },
  offIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
});
