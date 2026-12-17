import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { Card } from '@/components/Surfaces';
import { Icon } from '@/components/Icon';
import { useAlertInput, useNow } from '@/features/notifications/useAlerts';
import { todayJob } from './job';

/**
 * Pinned at the top of Today, like a delivery app's live order card: today's must-dos with
 * progress and one button for the next one. It goes away once everything is done.
 */
export function TodayJobCard() {
  const { colors } = useTheme();
  const { can } = useRole();
  const now = useNow();
  const { ready, input } = useAlertInput(now);
  if (!ready) return null;
  const job = todayJob(input, { canMark: can('attendance.mark') });
  if (job.total === 0 || job.allDone) return null;
  const next = job.steps.find((s) => !s.done)!;

  return (
    <Card padded style={{ gap: 10, borderWidth: 1.5, borderColor: colors.acc }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <AppText variant="title2" accessibilityRole="header">Today’s job</AppText>
        <AppText variant="caption">{job.done} of {job.total} done</AppText>
      </View>
      <Bar segments={[{ pct: (job.done / job.total) * 100, tone: 'ok' }]} label={`${job.done} of ${job.total} done`} />
      {job.steps.map((s) => {
        const isNext = s === next;
        return (
          <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`${s.title}${s.done ? ', done' : ''}. ${s.detail}`}
            onPress={() => router.push(s.href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
              backgroundColor: s.done ? colors.ok : 'transparent', borderWidth: s.done ? 0 : 2, borderColor: isNext ? colors.acc : colors.line2 }}>
              {s.done ? <Icon name="check" size={15} color="#FFFFFF" strokeWidth={3} /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium" tone={s.done ? 'ink3' : 'ink'} style={s.done ? { textDecorationLine: 'line-through' } : undefined} numberOfLines={1}>{s.title}</AppText>
              <AppText variant="caption" numberOfLines={2}>{s.detail}</AppText>
            </View>
            {isNext ? (
              <View style={{ minHeight: 34, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.acc }}>
                <AppText style={{ color: '#FFFFFF', fontSize: 15, fontFamily: font.semibold }}>{s.action}</AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </Card>
  );
}
