import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import { useWorkspace } from '@/auth/AuthProvider';
import { useLabours } from '@/data/repositories/fieldRepos';
import { crewCtx, useCrewRange, useSaveCrew } from '@/data/repositories/peopleRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { NavBar, ScreenHeader, SyncBadge } from '@/components/Chrome';
import { EmptyState } from '@/components/Surfaces';
import { activePainters, type LabourRow } from '@/features/attendance/register';
import {
  activeLabourIds, buildGrid, copyWeekOps, setCellOps, siteColours, siteLetters, totalsBySite, weekDates,
} from './logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const SHIFTS = [0.5, 1, 1.5, 2] as const;
const shiftLabel = (n: number) => (n === 0.5 ? '½' : n === 1.5 ? '1½' : String(n));

/** Crew plan — the "Crew plan" artboard: painters × Mon–Sun, a site colour per cell. */
export function CrewPlanScreen({ withBack }: { withBack?: boolean }) {
  const toast = useToast();
  const ws = useWorkspace();
  const { colors } = useTheme();
  const [monday, setMonday] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const dates = useMemo(() => weekDates(monday), [monday]);
  const prevDates = useMemo(() => weekDates(addDays(monday, -7)), [monday]);
  const from = prevDates[0];
  const to = dates[6];

  const labours = useLabours();
  const sites = useSites();
  const crew = useCrewRange(from, to);
  const save = useSaveCrew(from, to);

  const painters = useMemo(() => activePainters(labours.data ?? []), [labours.data]);
  const active = useMemo(() => activeLabourIds(labours.data ?? []), [labours.data]);
  const allSites = sites.data ?? [];
  const pickable = allSites.filter((s) => s.status === 'Ongoing');
  const colour = useMemo(() => siteColours(allSites.map((s) => s.id)), [allSites]);
  const letter = useMemo(() => siteLetters(allSites), [allSites]);
  const name = useMemo(() => new Map(allSites.map((s) => [s.id, s.site_name])), [allSites]);

  const rows = crew.data ?? [];
  const thisWeek = rows.filter((r) => dates.includes(r.date));
  const grid = useMemo(() => buildGrid(thisWeek, painters.map((p) => p.id), dates), [thisWeek, painters, dates]);
  const totals = totalsBySite(thisWeek, dates, active);

  const [cell, setCell] = useState<{ labour: LabourRow; date: string } | null>(null);

  const isNext = monday > startOfWeek(new Date(), { weekStartsOn: 1 });
  const isThis = format(monday, 'yyyy-MM-dd') === format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const subtitle = `${isThis ? 'This week' : isNext ? 'Next week' : 'Week'} · ${format(monday, 'd MMM')} – ${format(addDays(monday, 6), 'd MMM')}`;

  const copyLastWeek = () => {
    const ops = copyWeekOps(rows.filter((r) => prevDates.includes(r.date)), prevDates, thisWeek, dates, active, crewCtx(ws));
    if (ops.length === 0) return toast.info('Nothing to copy', 'Last week has no plan, or every painter is already planned this week.');
    save.mutate(ops, { onError: (e) => toast.error("Couldn't copy", (e as Error).message) });
  };

  const choose = (choice: { siteId: string; shift: number } | null) => {
    if (!cell) return;
    const ops = setCellOps(thisWeek, cell.labour.id, cell.date, choice, crewCtx(ws));
    setCell(null);
    save.mutate(ops, { onError: (e) => toast.error("Couldn't save", (e as Error).message) });
  };

  const current = cell ? grid.get(cell.labour.id)?.[dates.indexOf(cell.date)] ?? null : null;
  const legendIds = [...new Set(thisWeek.map((r) => r.site_id))];

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {withBack ? <NavBar transparent right={<SyncBadge />} /> : null}
      {withBack ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <AppText variant="caption">{subtitle}</AppText>
          <AppText variant="largeTitle" accessibilityRole="header">Crew plan</AppText>
        </View>
      ) : (
        <ScreenHeader subtitle={subtitle} title="Crew plan" right={<SyncBadge />} />
      )}

      <View style={styles.weekBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => setMonday(addDays(monday, -7))} style={styles.arrow}>
          <Icon name="back" color={colors.ink2} strokeWidth={2} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={() => setMonday(addDays(monday, 7))} style={styles.arrow}>
          <Icon name="chevronRight" color={colors.ink2} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Button title="Copy last week" variant="secondary" compact onPress={copyLastWeek} loading={save.isPending} />
      </View>

      {legendIds.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.legend}>
          {legendIds.map((id) => (
            <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colour.get(id) ?? colors.line2 }} />
              <AppText style={{ fontSize: 12, color: colors.ink2 }}>{letter.get(id) ?? '?'} · {name.get(id) ?? 'Hidden site'}</AppText>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {labours.isPending || crew.isPending ? <ListSkeleton rows={6} label="Loading plan" />
        : painters.length === 0 ? <EmptyState title="No painters yet" />
        : (
          <ScrollView style={{ flex: 1, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line }}>
            <View style={[styles.gridRow, { borderBottomColor: colors.line }]}>
              <View style={styles.nameCol} />
              {dates.map((d) => (
                <AppText key={d} style={[styles.dayHead, { color: colors.ink3 }]}>{format(new Date(`${d}T12:00:00`), 'EEE')}</AppText>
              ))}
            </View>
            {painters.map((p) => (
              <View key={p.id} style={[styles.gridRow, { borderBottomColor: colors.rowLine }]}>
                <AppText numberOfLines={1} style={[styles.nameCol, { fontSize: 14, fontFamily: font.medium, color: colors.ink }]}>{p.name}</AppText>
                {(grid.get(p.id) ?? []).map((c, i) => {
                  const label = c ? `${p.name}, ${format(new Date(`${dates[i]}T12:00:00`), 'EEEE')}: ${name.get(c.siteId) ?? 'hidden site'}, ${c.shift} shift` : `${p.name}, ${format(new Date(`${dates[i]}T12:00:00`), 'EEEE')}: off`;
                  return (
                    <Pressable key={dates[i]} accessibilityRole="button" accessibilityLabel={label} onPress={() => setCell({ labour: p, date: dates[i] })}
                      style={[styles.cell, c
                        ? { backgroundColor: colour.get(c.siteId) ?? colors.ink3 }
                        : { backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line2 }]}>
                      {c ? <AppText style={styles.cellText}>{letter.get(c.siteId) ?? '?'}{c.shift !== 1 ? shiftLabel(c.shift) : ''}</AppText> : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        )}

      <View style={[styles.foot, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        <AppText variant="caption" style={{ flex: 1 }}>
          <AppText variant="caption" numeric style={{ color: colors.ink, fontFamily: font.semibold }}>{totals.total}</AppText> shifts planned
          {[...totals.by.entries()].map(([id, n]) => ` · ${(name.get(id) ?? '?').split(' ')[0]} ${n}`).join('')}
        </AppText>
      </View>

      <Sheet visible={!!cell} onClose={() => setCell(null)}
        title={cell ? `${cell.labour.name} · ${format(new Date(`${cell.date}T12:00:00`), 'EEE d MMM')}` : undefined}>
        <ScrollView contentContainerStyle={{ gap: 4 }}>
          {pickable.map((s) => (
            <View key={s.id} style={[styles.siteRow, current?.siteId === s.id && { backgroundColor: colors.accWash }]}>
              <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colour.get(s.id) }} />
              <AppText variant="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{s.site_name}</AppText>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {SHIFTS.map((n) => {
                  const on = current?.siteId === s.id && current.shift === n;
                  return (
                    <Pressable key={n} onPress={() => choose({ siteId: s.id, shift: n })} accessibilityRole="radio" accessibilityState={{ selected: on }}
                      accessibilityLabel={`${s.site_name}, ${n} shift`}
                      style={[styles.shift, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.acc : colors.surface }]}>
                      <AppText style={{ fontSize: 13, fontFamily: font.semibold, color: on ? colors.onAcc : colors.ink2 }}>{shiftLabel(n)}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
          {pickable.length === 0 ? <AppText variant="caption">No ongoing sites you can plan for.</AppText> : null}
          <Button title="Off this day" variant="secondary" onPress={() => choose(null)} style={{ marginTop: 8 }} disabled={!current} />
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  weekBar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingBottom: 8 },
  arrow: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  legend: { gap: 14, paddingHorizontal: 16, paddingBottom: 10 },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 12, paddingVertical: 5, borderBottomWidth: 1 },
  nameCol: { width: 92 },
  dayHead: { flex: 1, fontSize: 12, textAlign: 'center' },
  cell: { flex: 1, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  cellText: { color: '#FFFFFF', fontSize: 12, fontFamily: font.semibold },
  foot: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1 },
  siteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 8, borderRadius: radius.control },
  shift: { minWidth: 36, height: 36, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
