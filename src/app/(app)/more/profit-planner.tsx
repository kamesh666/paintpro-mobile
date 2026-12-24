import { useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useLabours } from '@/data/repositories/fieldRepos';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import {
  CONTRACT_PRESETS, DAY_PRESETS, DEFAULT_PLAN, MARGIN_PRESETS, plan, planSummary, teamAverageWage,
  type Direction, type MixRole, type PlanInput, type WageMode,
} from '@/features/planner/profit';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { ActionBar, NavBar, Screen, Segmented } from '@/components/Chrome';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/Blocks';
import { Stepper } from '@/components/Stepper';
import { Card, SectionTitle } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';

const lakh = (n: number) => (n >= 100000 ? `₹${+(n / 100000).toFixed(2)} Lakh` : `₹${n / 1000}k`);
const inr = (n: number) => formatINR(Math.round(n));

/** Row of tappable presets; the selected one is filled (the web's pill presets). */
function Presets<T extends number>({ values, value, onPick, label, text }: { values: T[]; value: number; onPick: (v: T) => void; label: string; text: (v: T) => string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.presets} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {values.map((v) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onPick(v)}
            style={[styles.preset, { backgroundColor: on ? colors.cta : colors.tile }]}>
            <AppText variant="label" style={{ color: on ? colors.onCta : colors.ink }}>{text(v)}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Profit planner — the web's "Contract Labour Budget & Profit Planner": from a fixed contract
 * value and a target margin, how much can go on labour, how many man-shifts that buys, and
 * the crew size and days it means. Contractor-only: it shows margins and wages.
 */
export default function ProfitPlannerScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const toast = useToast();
  const labours = useLabours();
  const team = useMemo(() => teamAverageWage(labours.data ?? []), [labours.data]);

  const [p, setP] = useState<Omit<PlanInput, 'teamWage'>>(DEFAULT_PLAN);
  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => setP((x) => ({ ...x, [k]: v }));
  const setMix = (role: keyof PlanInput['mix'], patch: Partial<MixRole>) => setP((x) => ({ ...x, mix: { ...x.mix, [role]: { ...x.mix[role], ...patch } } }));
  const [contractText, setContractText] = useState(String(DEFAULT_PLAN.contract));
  const input: PlanInput = { ...p, teamWage: team.wage };
  const r = plan(input);

  if (!can('profitability.view')) return <Redirect href="/more" />;

  const setContract = (n: number) => { set('contract', n); setContractText(String(n)); };
  const share = () => Share.share({ message: planSummary(input, r, inr) }).catch(() => toast.error('Couldn’t share the plan'));
  const mixRows: [keyof PlanInput['mix'], string][] = [['master', 'Master'], ['painter', 'Painter'], ['helper', 'Helper']];

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Screen contentGap={16}>
        <NavBar transparent />
        <View style={{ paddingHorizontal: 16, gap: 2 }}>
          <AppText variant="largeTitle" accessibilityRole="header">Profit planner</AppText>
          <AppText variant="caption">Labour budget, man-shifts and crew size that keep your margin on a fixed contract.</AppText>
        </View>

        {/* Results first: what the contract allows. */}
        <View style={[styles.hero, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
          <AppText variant="section" tone="ink3">Max labour budget</AppText>
          <AppText numeric style={{ fontSize: 34, lineHeight: 40, fontFamily: font.bold, letterSpacing: -0.8 }}>{inr(r.labour)}</AppText>
          <AppText variant="caption">Contract minus {p.marginPct}% profit{p.buffer ? ` and ${p.bufferPct}% buffer` : ''}.</AppText>
          <View style={styles.bar} accessibilityLabel={`Profit ${Math.round(r.split.profit)}%, labour ${Math.round(r.split.labour)}%, buffer ${Math.round(r.split.buffer)}%`}>
            <View style={{ flex: r.split.profit || 0.0001, backgroundColor: colors.ok }} />
            <View style={{ flex: r.split.labour || 0.0001, backgroundColor: colors.acc }} />
            {r.buffer ? <View style={{ flex: r.split.buffer, backgroundColor: colors.warn }} /> : null}
          </View>
          <View style={styles.legend}>
            {[['Profit', r.profit, colors.ok], ['Labour', r.labour, colors.acc], ...(r.buffer ? [['Buffer', r.buffer, colors.warn] as const] : [])].map(([k, v, c]) => (
              <View key={k as string} style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.dot, { backgroundColor: c as string }]} />
                  <AppText variant="label" tone="ink">{k as string} {Math.round(((v as number) / (p.contract || 1)) * 100)}%</AppText>
                </View>
                <AppText variant="caption" numeric>{inr(v as number)}</AppText>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: colors.chipOkBg }]}>
            <AppText variant="label" style={{ color: colors.chipOkFg }}>Target profit</AppText>
            <AppText numeric style={[styles.tileNum, { color: colors.chipOkFg }]}>{inr(r.profit)}</AppText>
            <AppText variant="caption" style={{ color: colors.chipOkFg }}>{p.marginPct}% margin</AppText>
          </View>
          <View style={[styles.tile, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
            <AppText variant="label" tone="ink3">Man-shifts</AppText>
            <AppText numeric style={styles.tileNum}>{r.shifts}</AppText>
            <AppText variant="caption">at {inr(r.wage)} a shift</AppText>
          </View>
        </View>
        <View style={[styles.crewCard, { backgroundColor: colors.cta }]}>
          <View style={{ flex: 1 }}>
            <AppText numeric style={{ fontSize: 28, lineHeight: 34, fontFamily: font.bold, color: colors.onCta }}>
              {r.crew} painters × {r.days} days
            </AppText>
            <AppText style={{ color: colors.onCta, opacity: 0.75, fontSize: 13 }}>
              ~{r.weeks.toFixed(1)} weeks · {inr(r.daily)} a day in wages
            </AppText>
          </View>
          <Icon name="crew" size={28} color={colors.onCta} strokeWidth={1.8} />
        </View>

        <SectionTitle title="1 · Contract and margin" />
        <Card padded style={{ gap: 12, borderRadius: 20 }}>
          <AppText variant="label" tone="ink3">Fixed contract value</AppText>
          <View style={[styles.amount, { borderColor: colors.line }]}>
            <AppText style={{ fontSize: 22, color: colors.ink3 }}>₹</AppText>
            <TextInput value={contractText} keyboardType="number-pad" accessibilityLabel="Fixed contract value in rupees" maxFontSizeMultiplier={1.2}
              onChangeText={(t) => { const d = t.replace(/\D/g, ''); setContractText(d); set('contract', Number(d) || 0); }}
              style={{ flex: 1, fontSize: 22, fontFamily: font.bold, color: colors.ink }} />
          </View>
          <Presets label="Contract value" values={CONTRACT_PRESETS} value={p.contract} onPick={setContract} text={lakh} />
          <View style={{ height: 4 }} />
          <Stepper label="Target profit" value={p.marginPct} step={1} min={5} max={50} format={(n) => `${n}%`} onChange={(v) => set('marginPct', v)} />
          <Presets label="Target profit" values={MARGIN_PRESETS} value={p.marginPct} onPick={(v) => set('marginPct', v)} text={(v) => `${v}%`} />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: p.buffer }} onPress={() => set('buffer', !p.buffer)} style={styles.checkRow}>
            <View style={[styles.box, { borderColor: p.buffer ? colors.acc : colors.line2, backgroundColor: p.buffer ? colors.acc : 'transparent' }]}>
              {p.buffer ? <Icon name="check" size={14} color={colors.onAcc} strokeWidth={3} /> : null}
            </View>
            <AppText style={{ flex: 1, fontSize: 16 }}>Safety buffer</AppText>
            <AppText numeric variant="bodyMedium">{p.buffer ? inr(r.buffer) : 'Off'}</AppText>
          </Pressable>
          {p.buffer ? <Stepper label="Buffer" value={p.bufferPct} step={1} min={2} max={15} format={(n) => `${n}%`} onChange={(v) => set('bufferPct', v)} last /> : null}
        </Card>

        <SectionTitle title="2 · Shift wage" />
        <Card padded style={{ gap: 12, borderRadius: 20 }}>
          <Segmented<WageMode> label="Shift wage from" value={p.wageMode} onChange={(v) => set('wageMode', v)}
            options={[{ value: 'team', label: 'Roster avg' }, { value: 'custom', label: 'Custom' }, { value: 'mix', label: 'Crew mix' }]} />
          {p.wageMode === 'team' ? (
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="bodyMedium">Team average</AppText>
                <AppText numeric variant="bodyMedium" style={{ color: colors.accInk }}>{inr(team.wage)} / shift</AppText>
              </View>
              <AppText variant="caption">
                {team.count ? `Worked out from the ${team.count} active workers on your roster.` : labours.isPending ? 'Loading your roster…' : 'No workers on the roster yet, so ₹800 is used.'}
              </AppText>
            </View>
          ) : p.wageMode === 'custom' ? (
            <Stepper label="Wage a shift" value={p.customWage} step={50} min={100} format={inr} onChange={(v) => set('customWage', v)} last />
          ) : (
            <View>
              {mixRows.map(([k, label], i) => (
                <View key={k}>
                  <Stepper label={`${label} wage`} value={p.mix[k].wage} step={50} min={100} format={inr} onChange={(v) => setMix(k, { wage: v })} />
                  <Stepper label={`${label} share`} value={p.mix[k].share} step={5} min={0} max={100} format={(n) => `${n}%`} onChange={(v) => setMix(k, { share: v })} last={i === mixRows.length - 1} />
                </View>
              ))}
              <AppText variant="caption" style={{ paddingTop: 8 }}>Blended: {inr(r.wage)} a shift</AppText>
            </View>
          )}
        </Card>

        <SectionTitle title="3 · Crew and timeline" />
        <Card padded style={{ gap: 12, borderRadius: 20 }}>
          <Segmented<Direction> label="Work out" value={p.direction} onChange={(v) => set('direction', v)}
            options={[{ value: 'days', label: 'Crew for days' }, { value: 'crew', label: 'Days for crew' }]} />
          {p.direction === 'days' ? (
            <>
              <Stepper label="Finish in" value={p.targetDays} step={1} min={2} max={60} format={(n) => `${n} days`} onChange={(v) => set('targetDays', v)} />
              <Presets label="Finish in" values={DAY_PRESETS} value={p.targetDays} onPick={(v) => set('targetDays', v)} text={(v) => `${v}d`} />
              <AppText variant="caption">Needs {r.crew} painters a day ({r.exactCrew.toFixed(1)} exactly).</AppText>
            </>
          ) : (
            <>
              <Stepper label="Painters you have" value={p.crew} step={1} min={1} max={25} onChange={(v) => set('crew', v)} />
              <AppText variant="caption">Done in {r.days} working days with the shifts the budget allows.</AppText>
            </>
          )}
          <Segmented<'6' | '7'> label="Work week" value={String(p.weekDays) as '6' | '7'} onChange={(v) => set('weekDays', Number(v) as 6 | 7)}
            options={[{ value: '6', label: '6 days (Mon–Sat)' }, { value: '7', label: '7 days' }]} />
        </Card>

        <SectionTitle title="Crew size and schedule" />
        <Card style={{ borderRadius: 20, overflow: 'hidden' }}>
          <View style={[styles.tr, { borderBottomColor: colors.line }]}>
            {['Crew', 'Days', 'Weeks', 'A week'].map((h, i) => <AppText key={h} variant="label" tone="ink3" style={[styles.td, i === 0 && styles.tdFirst]}>{h}</AppText>)}
          </View>
          {r.crewRows.map((c) => {
            const on = c.crew === r.crew;
            return (
              <View key={c.crew} style={[styles.tr, { borderBottomColor: colors.line, backgroundColor: on ? colors.accWash : undefined }]}
                accessibilityLabel={`${c.crew} painters: ${c.days} days, about ${c.weeks.toFixed(1)} weeks, ${inr(c.weekly)} a week`}>
                <AppText variant="bodyMedium" style={[styles.td, styles.tdFirst, on && { color: colors.accInk }]}>{c.crew} painters</AppText>
                <AppText numeric style={styles.td}>{c.days}</AppText>
                <AppText numeric tone="ink2" style={styles.td}>~{c.weeks.toFixed(1)}</AppText>
                <AppText numeric style={[styles.td, { color: colors.accInk, fontFamily: font.semibold }]}>{inr(c.weekly)}</AppText>
              </View>
            );
          })}
        </Card>

        <SectionTitle title="If the margin changes" />
        <Card style={{ borderRadius: 20, overflow: 'hidden' }}>
          <View style={[styles.tr, { borderBottomColor: colors.line }]}>
            {['Margin', 'Profit', 'Labour', 'Shifts', 'Days (5)'].map((h, i) => <AppText key={h} variant="label" tone="ink3" style={[styles.td, i === 0 && styles.tdFirst]}>{h}</AppText>)}
          </View>
          {r.marginRows.map((m) => {
            const on = m.margin === p.marginPct;
            return (
              <Pressable key={m.margin} accessibilityRole="button" onPress={() => set('marginPct', m.margin)}
                accessibilityLabel={`${m.margin}% margin: profit ${inr(m.profit)}, labour ${inr(m.labour)}, ${m.shifts} shifts, ${m.daysWith5} days with 5 painters. Tap to use`}
                style={[styles.tr, { borderBottomColor: colors.line, backgroundColor: on ? colors.accWash : undefined }]}>
                <AppText variant="bodyMedium" style={[styles.td, styles.tdFirst, { color: colors.chipOkFg }]}>{m.margin}%</AppText>
                <AppText numeric style={[styles.td, { color: colors.chipOkFg }]}>{inr(m.profit)}</AppText>
                <AppText numeric style={styles.td}>{inr(m.labour)}</AppText>
                <AppText numeric style={styles.td}>{m.shifts}</AppText>
                <AppText numeric tone="ink2" style={styles.td}>{m.daysWith5}</AppText>
              </Pressable>
            );
          })}
        </Card>
        <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Tap a margin to use it. Days (5) is with a crew of five.</AppText>
      </Screen>
      <ActionBar>
        <PillButton title="Share plan" icon="share" flex onPress={share} />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: 16, borderRadius: 24, padding: 18, gap: 6 },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 10, gap: 2 },
  legend: { flexDirection: 'row', gap: 8, marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tiles: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  tile: { flex: 1, borderRadius: 20, padding: 14, gap: 2 },
  tileNum: { fontSize: 24, lineHeight: 30, fontFamily: font.bold },
  crewCard: { marginHorizontal: 16, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  amount: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 54, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 46, borderBottomWidth: StyleSheet.hairlineWidth },
  td: { flex: 1, textAlign: 'right', fontSize: 13 },
  tdFirst: { flex: 1.3, textAlign: 'left' },
});
