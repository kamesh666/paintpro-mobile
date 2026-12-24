import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { HeroCard, PillButton } from '@/components/Blocks';
import { Icon } from '@/components/Icon';
import { useAlertInput, useNow } from '@/features/notifications/useAlerts';
import { todayJob } from './job';

/**
 * Today's hero card (on the tinted band): the next must-do as the title, one dark button for it,
 * then the other must-dos as a short checklist. It goes away once everything is done.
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
    <HeroCard kicker={`Today’s job · ${job.done} of ${job.total} done`} title={next.title} body={next.detail}>
      <Bar segments={[{ pct: (job.done / job.total) * 100, tone: 'ok' }]} label={`${job.done} of ${job.total} done`} />
      <View style={{ flexDirection: 'row' }}>
        <PillButton title={next.action} onPress={() => router.push(next.href)} />
      </View>
      {job.steps.filter((s) => s !== next).map((s) => (
        <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`${s.title}${s.done ? ', done' : ''}. ${s.detail}`}
          onPress={() => router.push(s.href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
            backgroundColor: s.done ? colors.ok : 'transparent', borderWidth: s.done ? 0 : 2, borderColor: colors.line2 }}>
            {s.done ? <Icon name="check" size={13} color="#FFFFFF" strokeWidth={3} /> : null}
          </View>
          <AppText variant="bodyMedium" tone={s.done ? 'ink3' : 'ink'} numberOfLines={1}
            style={[{ flex: 1, fontSize: 14 }, s.done ? { textDecorationLine: 'line-through' } : null]}>{s.title}</AppText>
          <Icon name="chevronRight" size={14} color={colors.ink3} strokeWidth={2.2} />
        </Pressable>
      ))}
    </HeroCard>
  );
}
