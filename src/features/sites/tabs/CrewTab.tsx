import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useLabours, useSaveAttendanceDay } from '@/data/repositories/fieldRepos';
import { newId } from '@/data/ids';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Chrome';
import { Sheet } from '@/components/Sheet';
import { Avatar, Card, EmptyState } from '@/components/Surfaces';
import { weekDates } from '@/features/crew/logic';
import { SHIFT_OPTIONS, buildDrafts, diffForSave, setShift, setSite, type AttendanceRow, type LabourRow, type Shift } from '@/features/attendance/register';
import { useSitesWithMoney } from '../useSiteData';
import { shiftMatrix, shiftText, workReport } from '../shiftMatrix';
import { barTone, type SiteRow } from '../logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const NAME_W = 132;
const DAY_W = 50;
const pct = (v: number, of: number) => (of > 0 ? `${(Math.round((v / of) * 1000) / 10).toLocaleString('en-IN')}%` : '—');

/**
 * Crew & shifts — the web's "Weekly Attendance & Shift Grid" for one project:
 * week KPIs, then a painter × day matrix of shifts worked here, with wages and % of the contract.
 * Tap a day to change a painter's shift on this project (same rule as the register: one row per painter per day).
 */
export function CrewTab({ site }: { site: SiteRow }) {
  const toast = useToast();
  const { can } = useRole();
  const { colors } = useTheme();
  const data = useSitesWithMoney();
  const labours = useLabours();
  const [monday, setMonday] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [showAll, setShowAll] = useState(false);
  const [cell, setCell] = useState<{ labour: LabourRow; date: string } | null>(null);

  const dates = useMemo(() => weekDates(monday), [monday]);
  const all = useMemo(() => labours.data ?? [], [labours.data]);
  const m = useMemo(() => shiftMatrix(data.attendance, all, site.id, dates, showAll), [data.attendance, all, site.id, dates, showAll]);
  const money = data.bySite.get(site.id)?.money;
  const seesMoney = can('payroll.view');
  const editable = can('attendance.mark') && site.status !== 'Completed';
  const contract = site.site_type !== 'Labour-Based';
  const value = money?.billing ?? Number(site.total_budget || 0);
  const today = format(new Date(), 'yyyy-MM-dd');
  const thisMonday = startOfWeek(new Date(), { weekStartsOn: 1 });
  const isThis = format(monday, 'yyyy-MM-dd') === format(thisMonday, 'yyyy-MM-dd');
  const range = `${format(monday, 'MMM d')} – ${format(addDays(monday, 6), 'MMM d, yyyy')}`;
  const dayLabels = dates.map((d) => format(new Date(`${d}T12:00:00`), 'EEE'));

  const shareReport = () => Share.share({ message: workReport(site.site_name, range, m, dayLabels, seesMoney) })
    .catch((e) => toast.error("Couldn't share", (e as Error).message));

  if (data.isPending || labours.isPending) return <View style={{ paddingTop: 12 }}><ListSkeleton figures={2} /></View>;

  const kpi = (label: string, tone: string, big: string, sub: string, bar?: number) => (
    <Card padded style={styles.kpi}>
      <AppText style={{ fontSize: 11, fontFamily: font.semibold, color: tone }}>{label}</AppText>
      <AppText numeric style={{ fontSize: 24, lineHeight: 30, fontFamily: font.bold, color: tone }}>{big}</AppText>
      {bar != null ? <Bar segments={[{ pct: Math.min(100, bar), tone: barTone(bar) }]} label={`${bar}% of budget used`} /> : null}
      <AppText variant="caption" style={{ fontSize: 12 }}>{sub}</AppText>
    </Card>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 4, paddingBottom: 32 }}>
        <Card padded style={{ gap: 10 }}>
          <AppText variant="title3">Weekly attendance & shift grid</AppText>
          <AppText variant="caption">
            Monday–Sunday shifts on {site.site_name}. {contract ? 'Fixed-price contract: labour cost is shown against the contract value.' : `Labour-based: billed at ${formatINR(Number(site.client_rate_per_shift || 0))} per shift.`}
          </AppText>
          <Button title="Share work report" icon="share" variant="secondary" compact onPress={shareReport} disabled={m.shifts === 0} />
        </Card>

        <View style={styles.weekBar}>
          <Pressable onPress={() => setMonday((d) => addDays(d, -7))} accessibilityRole="button" accessibilityLabel="Previous week" style={[styles.arrow, { backgroundColor: colors.wash2 }]}>
            <AppText tone="acc" style={{ fontSize: 20 }}>‹</AppText>
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <AppText variant="caption" style={{ fontSize: 11 }}>{isThis ? 'Current week' : 'Billing period (Mon – Sun)'}</AppText>
            <AppText variant="bodyMedium">{range}</AppText>
          </View>
          <Pressable onPress={() => setMonday((d) => addDays(d, 7))} accessibilityRole="button" accessibilityLabel="Next week" style={[styles.arrow, { backgroundColor: colors.wash2 }]}>
            <AppText tone="acc" style={{ fontSize: 20 }}>›</AppText>
          </Pressable>
        </View>

        <View style={styles.kpis}>
          {kpi('Total shifts', colors.acc, `${shiftText(m.shifts)}`, `${m.painters} ${m.painters === 1 ? 'painter' : 'painters'} worked`)}
          {seesMoney ? kpi('Labour cost this week', colors.bad, formatINR(m.wage), contract ? `${pct(m.wage, value)} of the contract` : `Billed ${formatINR(m.shifts * Number(site.client_rate_per_shift || 0))}`) : null}
          {seesMoney && money ? kpi('Spent to date', colors.acc, formatINR(money.spent), contract ? `${money.usedPct}% of ${formatINR(money.budget)}` : `${formatINR(money.billing)} billed so far`, contract ? money.usedPct : undefined) : null}
          {seesMoney && money ? kpi(contract ? 'Contract margin left' : 'Expected profit', money.expectedProfit > 0 ? colors.ok : colors.bad, formatINR(money.expectedProfit), `${pct(money.expectedProfit, money.billing)} of the ${contract ? 'contract' : 'billing'}`) : null}
        </View>

        <Card style={{ paddingVertical: 4 }}>
          <View style={styles.matrixHead}>
            <AppText variant="bodyMedium">Shifts by painter</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="caption" style={{ fontSize: 12 }}>All painters</AppText>
              <Switch value={showAll} onValueChange={setShowAll} accessibilityLabel="Show all registered painters, including 0 shifts"
                trackColor={{ true: colors.acc, false: colors.line2 }} />
            </View>
          </View>
          {m.rows.length === 0 ? (
            <EmptyState title="No shifts this week" body={editable ? 'Turn on All painters and tap a day to mark a shift.' : undefined} />
          ) : (
            <View style={{ flexDirection: 'row' }}>
              {/* Fixed name column */}
              <View style={{ width: NAME_W }}>
                <View style={[styles.headCell, { borderBottomColor: colors.line }]}><AppText tone="ink3" style={styles.headTxt}>Painter</AppText></View>
                {m.rows.map((r) => (
                  <View key={r.labour.id} style={[styles.bodyCell, { borderBottomColor: colors.rowLine, flexDirection: 'row', gap: 8, paddingLeft: 12 }]}>
                    <Avatar label={initials(r.labour.name)} size={28} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText numberOfLines={1} style={{ fontSize: 13, fontFamily: font.semibold }}>{r.labour.name}</AppText>
                      <AppText variant="caption" numberOfLines={1} style={{ fontSize: 11 }}>{r.labour.role}{seesMoney ? ` · ₹${r.labour.daily_wage}/d` : ''}</AppText>
                    </View>
                  </View>
                ))}
                <View style={[styles.footCell, { backgroundColor: colors.wash, paddingLeft: 12 }]}>
                  <AppText style={{ fontSize: 12, fontFamily: font.bold }}>Day total</AppText>
                  {seesMoney ? <AppText variant="caption" style={{ fontSize: 11 }}>Labour cost</AppText> : null}
                </View>
              </View>
              {/* Scrolling days and totals */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={{ flexDirection: 'row' }}>
                    {dates.map((d, i) => (
                      <View key={d} style={[styles.headCell, { width: DAY_W, alignItems: 'center', borderBottomColor: colors.line, backgroundColor: d === today ? colors.accWash : undefined }]}>
                        <AppText tone="ink3" style={styles.headTxt}>{dayLabels[i]}</AppText>
                        <AppText tone="ink3" style={[styles.headTxt, { color: colors.ink }]}>{format(new Date(`${d}T12:00:00`), 'd')}</AppText>
                      </View>
                    ))}
                    <View style={[styles.headCell, { width: 56, alignItems: 'center', borderBottomColor: colors.line, backgroundColor: colors.accWash }]}><AppText tone="ink3" style={[styles.headTxt, { color: colors.acc }]}>Total</AppText></View>
                    {seesMoney ? <View style={[styles.headCell, { width: 80, alignItems: 'flex-end', borderBottomColor: colors.line }]}><AppText tone="ink3" style={styles.headTxt}>Wage</AppText></View> : null}
                    {seesMoney && contract ? <View style={[styles.headCell, { width: 60, alignItems: 'flex-end', paddingRight: 12, borderBottomColor: colors.line }]}><AppText tone="ink3" style={[styles.headTxt, { color: colors.acc }]}>% of contract</AppText></View> : null}
                  </View>
                  {m.rows.map((r) => (
                    <View key={r.labour.id} style={{ flexDirection: 'row' }}>
                      {r.cells.map((c, i) => {
                        const d = dates[i];
                        const canTap = editable && r.labour.is_active && !r.labour.is_deleted;
                        return (
                          <Pressable key={d} disabled={!canTap} onPress={() => setCell({ labour: r.labour, date: d })}
                            accessibilityRole="button" accessibilityLabel={`${r.labour.name}, ${format(new Date(`${d}T12:00:00`), 'EEEE d MMM')}: ${c ? `${shiftText(Number(c.shift_count))} shifts` : 'no shift'}${canTap ? '. Tap to change' : ''}`}
                            style={[styles.bodyCell, { width: DAY_W, alignItems: 'center', borderBottomColor: colors.rowLine, backgroundColor: d === today ? colors.accWash : undefined }]}>
                            {c ? (
                              <View style={[styles.pill, { borderColor: colors.acc, backgroundColor: colors.surface }]}>
                                <AppText style={{ fontSize: 13, fontFamily: font.bold, color: colors.acc }}>{shiftText(Number(c.shift_count))}</AppText>
                              </View>
                            ) : <AppText tone="ink3">{canTap ? '+' : '–'}</AppText>}
                          </Pressable>
                        );
                      })}
                      <View style={[styles.bodyCell, { width: 56, alignItems: 'center', borderBottomColor: colors.rowLine, backgroundColor: colors.accWash }]}>
                        <View style={[styles.pill, { backgroundColor: r.shifts ? colors.acc : colors.wash2, borderColor: 'transparent' }]}>
                          <AppText style={{ fontSize: 13, fontFamily: font.bold, color: r.shifts ? '#fff' : colors.ink3 }}>{shiftText(r.shifts)}</AppText>
                        </View>
                      </View>
                      {seesMoney ? <View style={[styles.bodyCell, { width: 80, alignItems: 'flex-end', borderBottomColor: colors.rowLine }]}>
                        <AppText numeric style={{ fontSize: 13, fontFamily: font.bold, color: colors.bad }}>{formatINR(r.wage)}</AppText>
                      </View> : null}
                      {seesMoney && contract ? <View style={[styles.bodyCell, { width: 60, alignItems: 'flex-end', paddingRight: 12, borderBottomColor: colors.rowLine }]}>
                        <AppText numeric style={{ fontSize: 12, fontFamily: font.semibold, color: colors.acc }}>{pct(r.wage, value)}</AppText>
                      </View> : null}
                    </View>
                  ))}
                  <View style={{ flexDirection: 'row', backgroundColor: colors.wash }}>
                    {m.days.map((d, i) => (
                      <View key={dates[i]} style={[styles.footCell, { width: DAY_W, alignItems: 'center' }]}>
                        <AppText style={{ fontSize: 13, fontFamily: font.bold }}>{d.shifts ? shiftText(d.shifts) : '0'}</AppText>
                        {seesMoney ? <AppText style={{ fontSize: 10, color: d.cost ? colors.bad : colors.ink3 }}>{d.cost ? `₹${d.cost.toLocaleString('en-IN')}` : '–'}</AppText> : null}
                      </View>
                    ))}
                    <View style={[styles.footCell, { width: 56, alignItems: 'center', backgroundColor: colors.acc }]}>
                      <AppText style={{ fontSize: 15, fontFamily: font.bold, color: '#fff' }}>{shiftText(m.shifts)}</AppText>
                    </View>
                    {seesMoney ? <View style={[styles.footCell, { width: 80, alignItems: 'flex-end' }]}>
                      <AppText numeric style={{ fontSize: 13, fontFamily: font.bold, color: colors.bad }}>{formatINR(m.wage)}</AppText>
                    </View> : null}
                    {seesMoney && contract ? <View style={[styles.footCell, { width: 60, alignItems: 'flex-end', paddingRight: 12 }]}>
                      <AppText numeric style={{ fontSize: 12, fontFamily: font.bold, color: colors.acc }}>{pct(m.wage, value)}</AppText>
                    </View> : null}
                  </View>
                </View>
              </ScrollView>
            </View>
          )}
        </Card>
        <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
          Shifts: 1 full · 0.5 half · 1.5 · 2 double.{editable ? ' Tap a day to change it.' : ''} Swipe the grid sideways for totals.
        </AppText>
      </Screen>
      {cell ? <ShiftSheet key={`${cell.labour.id}-${cell.date}`} site={site} labour={cell.labour} date={cell.date}
        attendance={data.attendance} siteName={(id) => data.sites.find((s) => s.id === id)?.site_name ?? 'another project'}
        onClose={() => setCell(null)} /> : null}
    </View>
  );
}

/** Set one painter's shift on this project for one day. Uses the register's save (works offline). */
function ShiftSheet({ site, labour, date, attendance, siteName, onClose }: {
  site: SiteRow; labour: LabourRow; date: string; attendance: AttendanceRow[]; siteName: (id: string) => string; onClose: () => void;
}) {
  const toast = useToast();
  const ws = useWorkspace();
  const { colors } = useTheme();
  const save = useSaveAttendanceDay(date);
  const saved = attendance.filter((a) => a.labour_id === labour.id && a.date === date);
  const current = saved.find((a) => a.site_id === site.id && !a.is_casual_work);
  const elsewhere = saved.find((a) => a !== current);

  const pick = (shift: Shift) => {
    let drafts = buildDrafts([labour], saved, { kind: 'site', siteId: site.id });
    if (shift > 0) drafts = setSite(drafts, labour.id, site.id);
    drafts = setShift(drafts, labour, shift);
    const ops = diffForSave(drafts, date, { orgId: ws.orgId, ownerUserId: ws.org?.owner_id ?? ws.userId, newId: () => newId('att') });
    if (ops.length === 0) return onClose();
    save.mutate(drafts, { onSuccess: onClose, onError: (e) => toast.error("Couldn't save the shift", (e as Error).message) });
  };

  return (
    <Sheet scroll visible onClose={onClose} title={`${labour.name} · ${format(new Date(`${date}T12:00:00`), 'EEE d MMM')}`}>
      <View style={{ gap: 14 }}>
        {elsewhere && shiftOn(elsewhere) ? (
          <AppText variant="caption" tone="warn">
            Marked at {elsewhere.is_casual_work ? 'casual work' : siteName(elsewhere.site_id ?? '')} that day ({shiftText(Number(elsewhere.shift_count))}). Picking a shift moves them to {site.site_name}.
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {SHIFT_OPTIONS.map((o) => {
            const on = current ? Number(current.shift_count) === o.value : o.value === 0 && !elsewhere;
            return (
              <Pressable key={o.value} onPress={() => pick(o.value)} disabled={save.isPending}
                accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.spoken}
                style={[styles.opt, { backgroundColor: on ? colors.acc : colors.wash2 }]}>
                <AppText style={{ fontSize: 18, fontFamily: font.bold, color: on ? '#fff' : colors.ink }}>{o.label}</AppText>
                <AppText style={{ fontSize: 10, color: on ? '#fff' : colors.ink3 }}>{o.value === 0 ? 'None' : `₹${Math.round(labour.daily_wage * o.value)}`}</AppText>
              </Pressable>
            );
          })}
        </View>
        <AppText variant="caption">Saved to attendance, so payroll and the register update too. Works offline.</AppText>
      </View>
    </Sheet>
  );
}

const shiftOn = (a: AttendanceRow) => Number(a.shift_count) > 0;

const styles = StyleSheet.create({
  weekBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  arrow: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  kpi: { flexBasis: '46%', flexGrow: 1, marginHorizontal: 0, gap: 4 },
  matrixHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8 },
  headCell: { height: 48, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: 1 },
  headTxt: { fontSize: 11, fontFamily: font.semibold },
  bodyCell: { height: 56, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  footCell: { height: 54, justifyContent: 'center', paddingHorizontal: 4 },
  pill: { minWidth: 36, height: 30, paddingHorizontal: 6, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  opt: { flex: 1, minHeight: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
