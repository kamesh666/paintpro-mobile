import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { format } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useSiteLedger, useUpdateRow } from '@/data/repositories/siteRepos';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { calculateStageBurnDownMetrics } from '@shared/lib/calculators/stage-allocator';
import type { Attendance, SiteStage } from '@shared/types';
import { toWeb } from '@/features/today/summary';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { Screen } from '@/components/Chrome';
import { EmptyState, FigureGrid, ListGroup } from '@/components/Surfaces';
import { stageView, type SiteRow, type StageRow } from '../logic';
import { useSitesWithMoney } from '../useSiteData';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const STATUSES = [
  { value: 'Pending', label: 'Not started' },
  { value: 'In Progress', label: 'Working' },
  { value: 'Completed', label: 'Done' },
] as const;

/** Stages — the "Site stages" artboard: target vs used shifts per stage (web burn-down). */
export function StagesTab({ site }: { site: SiteRow }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { can } = useRole();
  const ledger = useSiteLedger();
  const data = useSitesWithMoney();
  const update = useUpdateRow('site_stages');
  const [open, setOpen] = useState<StageRow | null>(null);

  const stages = useMemo(() => (ledger.data?.stages ?? []).filter((s) => s.site_id === site.id).sort((a, b) => a.order_index - b.order_index), [ledger.data, site.id]);
  const summary = useMemo(() => stages.length
    ? calculateStageBurnDownMetrics(toWeb<SiteStage>(stages), toWeb<Attendance>(data.attendance.filter((a) => a.site_id === site.id)))
    : null, [stages, data.attendance, site.id]);

  if (ledger.isPending) return <View style={{ paddingTop: 12 }}><ListSkeleton figures={2} /></View>;
  if (!summary) {
    return (
      <Screen contentContainerStyle={{ paddingTop: 12 }}>
        <EmptyState title="No stages for this site" body="Stages are added when the site is created (New site → Add standard stages), or in the web app." />
      </Screen>
    );
  }

  const setStatus = (stage: StageRow, status: string) => {
    setOpen(null);
    update.mutate({ id: stage.id, status, completion_date: status === 'Completed' ? format(new Date(), 'yyyy-MM-dd') : null },
      { onError: (e) => toast.error("Couldn't update", (e as Error).message) });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 32 }}>
        <FigureGrid figures={[
          { label: 'Shifts used', value: String(summary.totalConsumedShifts), unit: `of ${summary.totalAllocatedShifts}` },
          can('profitability.view')
            ? { label: 'Labour budget left', value: formatINR(summary.totalTargetLaborBudget - summary.totalActualLaborSpent),
                tone: summary.totalActualLaborSpent > summary.totalTargetLaborBudget ? 'bad' : undefined }
            : { label: 'Stages done', value: `${summary.completedStages} of ${summary.totalStages}` },
        ]} />
        {summary.totalConsumedShifts === 0 && data.attendance.some((a) => a.site_id === site.id) ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16 }}>
            Shifts count against a stage when attendance is tagged with it (the web register does this today).
          </AppText>
        ) : null}
        <ListGroup>
          {summary.stageMetrics.map((m, i) => {
            const st = stages.find((s) => s.id === m.stage.id)!;
            const v = stageView(st, m.shifts_consumed);
            return (
              <Pressable key={m.stage.id} onPress={() => can('field.add') && setOpen(st)} accessibilityRole="button"
                accessibilityLabel={`${m.stage.name}, ${v.label}, ${m.shifts_consumed} of ${m.stage.target_shifts} shifts. Change status`}
                style={({ pressed }) => [{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 }, pressed && { backgroundColor: colors.wash }]}>
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: v.done ? colors.ok : v.working ? colors.acc : colors.wash3 }}>
                  <AppText style={{ fontSize: 12, fontWeight: '600', color: v.done || v.working ? '#FFFFFF' : colors.ink2 }}>{v.done ? '✓' : i + 1}</AppText>
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <AppText variant="bodyMedium" style={{ flex: 1 }} numberOfLines={2}>{m.stage.name}</AppText>
                    <View style={{ paddingHorizontal: 7, height: 22, borderRadius: 3, justifyContent: 'center',
                      backgroundColor: { ok: colors.chipOkBg, warn: colors.chipWarnBg, acc: colors.chipAccBg, mute: colors.chipMuteBg }[v.tone] }}>
                      <AppText style={{ fontSize: 12, fontWeight: '600', color: { ok: colors.chipOkFg, warn: colors.chipWarnFg, acc: colors.chipAccFg, mute: colors.chipMuteFg }[v.tone] }}>{v.label}</AppText>
                    </View>
                  </View>
                  <Bar segments={[{ pct: v.pct, tone: v.done ? 'ok' : v.over ? 'warn' : 'acc' }]} />
                  <AppText variant="caption">
                    <AppText variant="caption" numeric style={{ color: colors.ink, fontWeight: '600' }}>{m.shifts_consumed}</AppText> of {m.stage.target_shifts} shifts · {Math.round(m.stage.adjusted_weight_pct)}% of work
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </ListGroup>
      </Screen>
      <Sheet scroll visible={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {STATUSES.map((s) => (
          <Button key={s.value} title={s.label} variant={open?.status === s.value ? 'primary' : 'secondary'} onPress={() => open && setStatus(open, s.value)} />
        ))}
      </Sheet>
    </View>
  );
}
