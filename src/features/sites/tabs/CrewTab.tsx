import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useLabours } from '@/data/repositories/fieldRepos';
import { crewCtx, useCrewRange, useSaveCrew } from '@/data/repositories/peopleRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Chrome';
import { Avatar, Card, EmptyState } from '@/components/Surfaces';
import { isActivePainter } from '@/features/painters/logic';
import { projectCrew, projectDaysOps, siteLetters, weekDates } from '@/features/crew/logic';
import type { LabourRow } from '@/features/attendance/register';
import type { SiteRow } from '../logic';

/**
 * Crew — who works on this project, day by day. Tap a day to put a worker on or off this project;
 * putting them on moves them off any other project that day (same rule as the crew plan).
 */
export function CrewTab({ site }: { site: SiteRow }) {
  const ws = useWorkspace();
  const { can } = useRole();
  const { colors } = useTheme();
  const editable = can('crew.plan') && site.status !== 'Completed';
  const [monday, setMonday] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const dates = useMemo(() => weekDates(monday), [monday]);
  const labours = useLabours();
  const sites = useSites();
  const crew = useCrewRange(dates[0], dates[6]);
  const save = useSaveCrew(dates[0], dates[6]);
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => crew.data ?? [], [crew.data]);
  const here = useMemo(() => projectCrew(rows, site.id, dates), [rows, site.id, dates]);
  const letter = useMemo(() => siteLetters(sites.data ?? []), [sites.data]);
  const siteName = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const painters = useMemo(() => (labours.data ?? []).filter(isActivePainter), [labours.data]);
  const onCrew = painters.filter((p) => here.has(p.id));
  const others = painters.filter((p) => !here.has(p.id));
  const shifts = rows.filter((r) => r.site_id === site.id && dates.includes(r.date)).reduce((s, r) => s + Number(r.shift_count), 0);
  const wages = onCrew.reduce((s, p) => s + (here.get(p.id)?.size ?? 0) * Number(p.daily_wage || 0), 0);

  const thisMonday = startOfWeek(new Date(), { weekStartsOn: 1 });
  const label = format(monday, 'yyyy-MM-dd') === format(thisMonday, 'yyyy-MM-dd') ? 'This week'
    : format(monday, 'yyyy-MM-dd') === format(addDays(thisMonday, 7), 'yyyy-MM-dd') ? 'Next week' : 'Week';
  const workDays = dates.slice(0, 6); // Mon–Sat

  const set = (p: LabourRow, days: string[], on: boolean) => {
    const ops = projectDaysOps(rows, p.id, site.id, days, on, crewCtx(ws));
    if (ops.length) save.mutate(ops);
  };

  const row = (p: LabourRow) => {
    const mine = here.get(p.id);
    const full = workDays.every((d) => mine?.has(d));
    return (
      <View key={p.id} style={[styles.row, { borderBottomColor: colors.rowLine }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar label={initials(p.name)} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="bodyMedium" numberOfLines={1}>{p.name}</AppText>
            <AppText variant="caption" numberOfLines={1}>{p.role} · {formatINR(Number(p.daily_wage || 0))}/day{mine?.size ? ` · ${mine.size} ${mine.size === 1 ? 'day' : 'days'}` : ''}</AppText>
          </View>
          {p.phone_number ? (
            <Pressable onPress={() => Linking.openURL(`tel:${p.phone_number}`)} accessibilityRole="button" accessibilityLabel={`Call ${p.name}`} hitSlop={6}
              style={[styles.call, { backgroundColor: colors.chipOkBg }]}>
              <AppText style={{ color: colors.chipOkFg, fontFamily: font.semibold, fontSize: 13 }}>Call</AppText>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.days}>
          {dates.map((d) => {
            const on = !!mine?.has(d);
            const elsewhere = !on ? rows.find((r) => r.labour_id === p.id && r.date === d) : undefined;
            const day = format(new Date(`${d}T12:00:00`), 'EEEEE');
            return (
              <Pressable key={d} disabled={!editable} onPress={() => set(p, [d], !on)}
                accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !editable }}
                accessibilityLabel={`${p.name}, ${format(new Date(`${d}T12:00:00`), 'EEEE d MMM')}${on ? ', on this project' : elsewhere ? `, at ${siteName.get(elsewhere.site_id) ?? 'another project'}` : ''}`}
                style={[styles.day, on ? { backgroundColor: colors.acc } : { backgroundColor: colors.wash2 }]}>
                <AppText style={{ fontSize: 11, color: on ? '#fff' : colors.ink3, fontFamily: font.medium }}>{day}</AppText>
                <AppText style={{ fontSize: 12, color: on ? '#fff' : colors.ink2, fontFamily: font.bold }}>
                  {on ? '✓' : elsewhere ? letter.get(elsewhere.site_id) ?? '•' : ''}
                </AppText>
              </Pressable>
            );
          })}
          {editable ? (
            <Pressable onPress={() => set(p, workDays, !full)} accessibilityRole="button"
              accessibilityLabel={full ? `Take ${p.name} off this project Monday to Saturday` : `Put ${p.name} on this project Monday to Saturday`}
              style={[styles.week, { borderColor: colors.line2 }]}>
              <AppText variant="label" tone={full ? 'bad' : 'acc'} style={{ fontSize: 12 }}>{full ? 'Clear' : 'Mon–Sat'}</AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <Screen contentContainerStyle={{ gap: 14, paddingTop: 4, paddingBottom: 32 }}>
      <View style={styles.weekBar}>
        <Pressable onPress={() => setMonday((m) => addDays(m, -7))} accessibilityRole="button" accessibilityLabel="Previous week" hitSlop={8} style={styles.arrow}>
          <AppText tone="acc" style={{ fontSize: 22 }}>‹</AppText>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <AppText variant="bodyMedium">{label}</AppText>
          <AppText variant="caption">{format(monday, 'd MMM')} – {format(addDays(monday, 6), 'd MMM')}</AppText>
        </View>
        <Pressable onPress={() => setMonday((m) => addDays(m, 7))} accessibilityRole="button" accessibilityLabel="Next week" hitSlop={8} style={styles.arrow}>
          <AppText tone="acc" style={{ fontSize: 22 }}>›</AppText>
        </Pressable>
      </View>

      <Card padded style={{ flexDirection: 'row' }}>
        {[[String(onCrew.length), onCrew.length === 1 ? 'worker' : 'workers'], [String(shifts), 'shifts'], [formatINR(wages), 'wages']].map(([v, k]) => (
          <View key={k} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <AppText variant="title2" numeric>{v}</AppText>
            <AppText variant="caption">{k}</AppText>
          </View>
        ))}
      </Card>

      {crew.isPending || labours.isPending ? <EmptyState title="Loading…" /> : painters.length === 0 ? (
        <EmptyState title="No workers yet" body="Add workers in More › Workers, then plan them here." />
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 20 }}>On this project</AppText>
            {onCrew.length ? <Card style={{ paddingHorizontal: 16 }}>{onCrew.map(row)}</Card>
              : <AppText variant="caption" style={{ paddingHorizontal: 20 }}>Nobody planned here {label.toLowerCase()}.{editable ? ' Add workers below.' : ''}</AppText>}
          </View>
          {editable ? (
            <View style={{ gap: 8 }}>
              <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 20 }}>Add workers</AppText>
              {showAll || others.length <= 6 ? (
                others.length ? <Card style={{ paddingHorizontal: 16 }}>{others.map(row)}</Card>
                  : <AppText variant="caption" style={{ paddingHorizontal: 20 }}>Every worker is on this project.</AppText>
              ) : (
                <View style={{ paddingHorizontal: 16 }}>
                  <Button title={`Show ${others.length} more workers`} variant="secondary" onPress={() => setShowAll(true)} />
                </View>
              )}
              <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
                A letter on a day means the worker is on another project then. Tapping that day moves them here.
              </AppText>
            </View>
          ) : site.status === 'Completed' ? (
            <AppText variant="caption" style={{ paddingHorizontal: 20 }}>This project is completed, so its crew can’t be changed.</AppText>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  weekBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { paddingVertical: 12, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  call: { paddingHorizontal: 12, minHeight: 32, borderRadius: 999, justifyContent: 'center' },
  days: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  day: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  week: { minHeight: 44, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
