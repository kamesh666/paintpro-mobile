import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addDays, format, isAfter, startOfDay, startOfWeek, subDays } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { useSites } from '@/data/repositories/sitesRepo';
import { useAttendanceDay, useCrewDay, useLabours, useSaveAttendanceDay } from '@/data/repositories/fieldRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { Banner, ScreenHeader, SyncBadge } from '@/components/Chrome';
import { Card, EmptyState } from '@/components/Surfaces';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { DayStrip, MIN_ROW, ShiftChips } from '@/features/attendance/components';
import {
  activePainters, buildDrafts, calcWage, copyInto, isDirty, isElsewhere, setCustomWage, setNotes, setShift, summary,
  type Drafts, type LabourRow, type Shift, type Target,
} from '@/features/attendance/register';

const iso = (d: Date) => format(d, 'yyyy-MM-dd');
const fmtShifts = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export default function AttendanceScreen() {
  const ws = useWorkspace();
  const { colors } = useTheme();
  const sync = useSync();
  const params = useLocalSearchParams<{ site?: string }>();

  const [day, setDay] = useState(() => startOfDay(new Date()));
  const date = iso(day);
  const weekStart = startOfWeek(day, { weekStartsOn: 1 });

  const sites = useSites();
  const labours = useLabours();
  const saved = useAttendanceDay(date);
  const crew = useCrewDay(date);
  const yesterday = useAttendanceDay(iso(subDays(day, 1)));
  const save = useSaveAttendanceDay(date);

  const ongoing = useMemo(() => (sites.data ?? []).filter((s) => s.status === 'Ongoing'), [sites.data]);
  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const [target, setTarget] = useState<Target | null>(null);
  useEffect(() => {
    if (target || !sites.data) return;
    const wanted = params.site && ongoing.find((s) => s.id === params.site);
    setTarget(wanted ? { kind: 'site', siteId: wanted.id } : ongoing[0] ? { kind: 'site', siteId: ongoing[0].id } : { kind: 'casual' });
  }, [ongoing, params.site, sites.data, target]);

  const painters = useMemo(() => activePainters(labours.data ?? []), [labours.data]);
  const labourById = useMemo(() => new Map(painters.map((l) => [l.id, l])), [painters]);

  // Drafts follow the saved day until the user edits; after that only a save or a
  // date change replaces them, so a background refetch never wipes their taps.
  const [drafts, setDrafts] = useState<Drafts>({});
  const editing = useRef(false);
  useEffect(() => {
    if (!labours.data || !saved.data || !target) return;
    if (editing.current) return;
    setDrafts(buildDrafts(labours.data, saved.data, target));
  }, [labours.data, saved.data, target, date]);

  const dirty = isDirty(drafts, date);
  const totals = target ? summary(drafts, target) : { present: 0, shifts: 0, wages: 0 };

  const [pickSite, setPickSite] = useState(false);
  const [editRow, setEditRow] = useState<LabourRow | null>(null);
  const [offlineSheet, setOfflineSheet] = useState<{ present: number; shifts: number; wages: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const edit = useCallback((fn: (d: Drafts) => Drafts) => {
    editing.current = true;
    setDrafts(fn);
  }, []);

  const changeDay = (d: Date) => {
    if (isAfter(startOfDay(d), startOfDay(new Date()))) return;
    const go = () => {
      editing.current = false;
      setNotice(null);
      setDay(startOfDay(d));
    };
    if (!dirty) return go();
    Alert.alert('Discard changes?', `You haven't saved ${format(day, 'EEEE')}'s attendance.`, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: go },
    ]);
  };

  const onShift = useCallback((labour: LabourRow, s: Shift) => {
    if (!target) return;
    Haptics.selectionAsync().catch(() => {});
    edit((d) => setShift(d, labour, s, target));
  }, [edit, target]);

  const copy = (source: 'plan' | 'yesterday') => {
    if (!target) return;
    const rows = source === 'plan' ? crew.data : yesterday.data;
    if (!rows) return setNotice(source === 'plan' ? 'Crew plan not loaded yet.' : 'Yesterday not loaded yet.');
    const r = copyInto(drafts, painters, rows, target);
    if (r.copied > 0) edit(() => r.drafts);
    const from = source === 'plan' ? 'the crew plan' : 'yesterday';
    setNotice(r.copied > 0
      ? `Copied ${r.copied} ${r.copied === 1 ? 'painter' : 'painters'} from ${from}. Check, then save.`
      : `Nothing to copy from ${from} for this site.`);
  };

  const onSave = async () => {
    if (!target) return;
    try {
      const r = await save.mutateAsync(drafts);
      editing.current = false;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (r.queuedWhileOffline) setOfflineSheet(totals);
      else setNotice(r.ops.length ? `Saved ${format(day, 'EEEE')}.` : 'Nothing changed.');
    } catch (e) {
      Alert.alert("Couldn't save", e instanceof Error ? e.message : 'Try again.');
    }
  };

  const targetLabel = !target ? '…' : target.kind === 'casual' ? 'Casual work' : siteName.get(target.siteId) ?? 'Site';

  const renderRow = useCallback(({ item: l }: { item: LabourRow }) => {
    const d = drafts[l.id];
    if (!d || !target) return null;
    const away = isElsewhere(d, target);
    const sub = away
      ? `At ${d.siteId ? siteName.get(d.siteId) ?? 'another site' : 'casual work'} · ${d.shift} shift`
      : `${l.role} · ${formatINR(d.shift > 0 ? d.wage : l.daily_wage)}${d.customWage ? ' (edited)' : ''}${d.notes ? ' · note' : ''}`;
    return (
      <View style={[styles.row, { backgroundColor: colors.surface, borderBottomColor: colors.rowLine }]}>
        <Pressable style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }} onPress={() => setEditRow(l)}
          accessibilityRole="button" accessibilityLabel={`${l.name}, ${sub}. Edit wage or note`}>
          <AppText variant="bodyMedium" numberOfLines={1}>{l.name}</AppText>
          <AppText variant="caption" numberOfLines={1} tone={away ? 'warn' : 'ink3'}>{sub}</AppText>
        </Pressable>
        <ShiftChips name={l.name} value={away ? null : d.shift} onChange={(s) => onShift(l, s)} />
      </View>
    );
  }, [colors, drafts, onShift, siteName, target]);

  const loading = labours.isPending || saved.isPending || sites.isPending;
  const loadError = labours.error || saved.error;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader subtitle={`Week of ${format(weekStart, 'd MMM')}`} title="Attendance" right={<SyncBadge />} />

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
        <Pressable onPress={() => setPickSite(true)} accessibilityRole="button" accessibilityLabel={`Site: ${targetLabel}. Change site`}
          style={[styles.picker, { backgroundColor: colors.surface, borderColor: colors.line2 }]}>
          <AppText variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{targetLabel}</AppText>
          <Icon name="chevronDown" size={16} color={colors.ink} strokeWidth={2} />
        </Pressable>
        <Button title="Copy plan" variant="secondary" compact onPress={() => copy('plan')} style={{ minHeight: 40 }} />
        <Button title="Yesterday" variant="secondary" compact onPress={() => copy('yesterday')} style={{ minHeight: 40 }} />
      </View>
      {notice ? <View style={{ paddingBottom: 8 }}><Banner>{notice}</Banner></View> : null}

      {loading && !labours.data ? (
        <EmptyState title="Loading painters…" />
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
          contentContainerStyle={{ borderTopWidth: 1, borderTopColor: colors.line }}
          initialNumToRender={20}
        />
      )}

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <View style={{ flex: 1 }} accessible accessibilityLabel={`${totals.present} present, ${totals.shifts} shifts, wages ${formatINR(totals.wages)}`}>
          <AppText variant="title3"><AppText variant="title3" numeric>{totals.present}</AppText> present · <AppText variant="title3" numeric>{fmtShifts(totals.shifts)}</AppText> shifts</AppText>
          <AppText variant="caption">Wages <AppText variant="caption" numeric style={{ fontFamily: font.semibold, color: colors.ink }}>{formatINR(totals.wages)}</AppText></AppText>
        </View>
        <Button title={dirty ? 'Save day' : 'Saved'} onPress={onSave} loading={save.isPending} disabled={!dirty} />
      </View>

      <Sheet visible={pickSite} onClose={() => setPickSite(false)} title="Mark attendance for">
        <View style={{ gap: 2 }}>
          {[...ongoing.map((s) => ({ t: { kind: 'site', siteId: s.id } as Target, label: s.site_name, sub: s.client_name })),
            { t: { kind: 'casual' } as Target, label: 'Casual work', sub: 'Not billed to a site' }].map(({ t, label, sub }) => {
            const on = target && JSON.stringify(t) === JSON.stringify(target);
            return (
              <Pressable key={label + (t.kind === 'site' ? t.siteId : '')} accessibilityRole="radio" accessibilityState={{ selected: !!on }}
                onPress={() => { setTarget(t); setPickSite(false); setNotice(null); }}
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
        </View>
      </Sheet>

      <RowSheet labour={editRow} drafts={drafts} onClose={() => setEditRow(null)}
        onWage={(id, wage, daily) => edit((d) => setCustomWage(d, id, wage, daily))}
        onNotes={(id, n) => edit((d) => setNotes(d, id, n))} />

      <Sheet visible={!!offlineSheet} onClose={() => setOfflineSheet(null)}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View style={[styles.offIcon, { backgroundColor: colors.chipWarnBg }]}>
            <Icon name="offline" size={20} color={colors.warnText} strokeWidth={2} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="title2" accessibilityRole="header">Saved on this phone</AppText>
            <AppText variant="caption" style={{ fontSize: 14, lineHeight: 20, marginTop: 2 }}>
              No internet right now. {format(day, 'EEEE')}'s attendance for {targetLabel} will upload by itself when you're back online.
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

function RowSheet({ labour, drafts, onClose, onWage, onNotes }: {
  labour: LabourRow | null; drafts: Drafts; onClose: () => void;
  onWage: (id: string, wage: number | null, daily: number) => void; onNotes: (id: string, notes: string) => void;
}) {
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
    if (n !== null && (!Number.isFinite(n) || n < 0)) return Alert.alert('Enter a valid amount');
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
  picker: { flex: 1, minHeight: 40, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, minHeight: MIN_ROW, borderBottomWidth: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: 56, borderRadius: radius.control },
  offIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
});
