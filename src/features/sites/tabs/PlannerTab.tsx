import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRole } from '@/auth/AuthProvider';
import { useSiteLedger, useUpdateRow } from '@/data/repositories/siteRepos';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState } from '@/components/Surfaces';
import { progressChange, stageChip, statusLabel, tradeGroups } from '../planner';
import type { SiteRow, TradePlanRow } from '../logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const STEPS = [0, 25, 50, 75, 90, 100];

/** Trade Planner: stages per trade with progress, shifts used vs ceiling and risk (web logic). */
export function PlannerTab({ site }: { site: SiteRow }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { can } = useRole();
  const ledger = useSiteLedger();
  const update = useUpdateRow('site_trade_stage_plans');
  const [open, setOpen] = useState<TradePlanRow | null>(null);
  const groups = useMemo(() => tradeGroups(ledger.data?.plans ?? [], site.id), [ledger.data, site.id]);
  const money = can('profitability.view');

  if (ledger.isPending) return <View style={{ paddingTop: 12 }}><ListSkeleton figures={2} /></View>;
  if (groups.length === 0) {
    return <Screen contentContainerStyle={{ paddingTop: 12 }}><EmptyState title="No trade plan for this site" body="Plans are made from the estimate in the web app (Trade Planner). They show here once made." /></Screen>;
  }

  const set = (p: TradePlanRow, pct: number) => {
    setOpen(null);
    update.mutate({ id: p.id, ...progressChange(pct) }, { onError: (e) => toast.error("Couldn't update", (e as Error).message) });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 32 }}>
        {groups.map((g) => (
          <Card key={g.trade}>
            <View style={{ padding: 16, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.rowLine }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <AppText variant="title3" style={{ flex: 1 }}>{g.trade}</AppText>
                <AppText variant="figure" numeric style={{ fontSize: 18 }}>{g.progress}%</AppText>
              </View>
              <Bar segments={[{ pct: g.progress, tone: 'ok' }]} label={`${g.trade} ${g.progress}% done`} />
              <AppText variant="caption">
                {g.area.toLocaleString('en-IN')} sq ft · <AppText variant="caption" numeric style={{ color: g.consumed > g.ceiling ? colors.bad : colors.ink, fontFamily: font.semibold }}>{g.consumed}</AppText> of {g.ceiling} shifts
                {money ? ` · ${formatINR(g.wage)} of ${formatINR(g.budget)} labour` : ''}
              </AppText>
              {money && g.bleed > 0 ? <AppText variant="caption" tone="bad">Losing {formatINR(g.bleed)} on stages over their shift limit</AppText> : null}
            </View>
            {g.stages.map(({ plan, risk }, i) => {
              const chip = stageChip(plan.status, risk);
              const used = Number(plan.target_shift_ceiling) > 0 ? (Number(plan.consumed_shifts) / Number(plan.target_shift_ceiling)) * 100 : 0;
              return (
                <Pressable key={plan.id} onPress={() => can('field.add') && setOpen(plan)} accessibilityRole="button"
                  accessibilityLabel={`${plan.stage_name}, ${plan.progress_pct}% done, ${plan.consumed_shifts} of ${plan.target_shift_ceiling} shifts, ${chip.label}. Update progress`}
                  style={({ pressed }) => [{ paddingHorizontal: 16, paddingVertical: 12, gap: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.rowLine }, pressed && { backgroundColor: colors.wash }]}>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <AppText variant="bodyMedium" numberOfLines={2} style={{ flex: 1, fontSize: 14 }}>{plan.stage_name.replace(/^Step \d+:\s*/, '')}</AppText>
                    <Chip label={chip.label} tone={chip.tone} />
                  </View>
                  <Bar segments={[{ pct: Math.min(100, used), tone: risk.isOverburn ? 'bad' : risk.riskRating === 'Tight' ? 'warn' : 'acc' }]} />
                  <AppText variant="caption">
                    {Number(plan.progress_pct)}% done · {Number(plan.consumed_shifts)} of {Number(plan.target_shift_ceiling)} shifts · {Math.round(Number(plan.planned_sqft_per_shift))} sq ft a shift
                  </AppText>
                </Pressable>
              );
            })}
          </Card>
        ))}
        <AppText variant="caption" style={{ paddingHorizontal: 16 }}>Shifts used are as stored by the web planner. Tap a stage to update how far it is.</AppText>
      </Screen>
      <Sheet scroll visible={!!open} onClose={() => setOpen(null)} title={open?.stage_name.replace(/^Step \d+:\s*/, '')}>
        {open ? (
          <>
            <AppText variant="caption">{statusLabel(open.status)} · {Number(open.progress_pct)}% done now</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STEPS.map((p) => {
                const on = Number(open.progress_pct) === p;
                return (
                  <Pressable key={p} onPress={() => set(open, p)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ minWidth: 64, height: 44, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
                      borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : colors.surface }}>
                    <AppText style={{ fontFamily: font.semibold, color: on ? colors.onAcc : colors.ink }}>{p === 100 ? 'Done' : `${p}%`}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <Button title="Cancel" variant="secondary" onPress={() => setOpen(null)} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
