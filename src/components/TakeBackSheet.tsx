import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { dueIfTaken } from '@shared/lib/calculators/payroll-calculator';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import type { WorkerWeeklyStatement } from '@shared/types/payroll';
import { useSetTakeBack } from '@/data/repositories/peopleRepos';
import { useSync } from '@/data/SyncProvider';
import { newAdvanceWeeks, weekName } from '@/features/pay/takeBack';
import { AppText } from './AppText';
import { Button } from './Button';
import { Banner } from './Chrome';
import { Field } from './Field';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { WeekPicker } from './WeekPicker';

/** "Take back ₹500 this week, the rest next week." */
export function TakeBackSheet({ statement, max, today, visible, onClose }: {
  statement: WorkerWeeklyStatement; max: number; today: string; visible: boolean; onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="How much to take back?">
      {visible ? <Body statement={statement} max={max} today={today} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Body({ statement: s, max, today, onClose }: { statement: WorkerWeeklyStatement; max: number; today: string; onClose: () => void }) {
  const toast = useToast();
  const { online } = useSync();
  const save = useSetTakeBack();
  const now = s.totalAdvancesToDeduct;
  const [text, setText] = useState(String(now));
  const weeks = newAdvanceWeeks(s.weekStartDate).slice(1);
  const [rest, setRest] = useState(weeks[0]);

  const clean = text.replace(/[,₹\s]/g, '');
  const take = clean === '' ? NaN : Math.round(Number(clean) * 100) / 100;
  const error = !Number.isFinite(take) || take < 0 ? 'Enter an amount, or 0 to take nothing this week.'
    : take > max ? `The most you can take back this week is ${formatINR(max)}.` : undefined;
  const less = !error && take < now;

  const submit = () => save.mutate({ labourId: s.labour.id, week: s.weekStartDate, take, now, restWeek: less ? rest : undefined }, {
    onSuccess: () => {
      onClose();
      toast.ok(`${formatINR(take)} comes off this pay`, less ? { body: `${formatINR(now - take)} comes off: ${weekName(rest, today)}` } : undefined);
    },
    onError: (e) => toast.error('Couldn’t change it', (e as Error).message),
  });

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
      <AppText variant="caption">{`${formatINR(now)} comes off ${s.labour.name}’s pay for this week now.`}</AppText>
      <Field label="Take back this week (₹)" value={text} onChangeText={setText} keyboardType="decimal-pad" selectTextOnFocus error={error} />
      {less ? (
        <View style={{ gap: 6 }}>
          <AppText variant="label">{`Take the other ${formatINR(now - take)} from`}</AppText>
          <WeekPicker label="Week for the rest" weeks={weeks} value={rest} today={today} onChange={setRest} />
        </View>
      ) : null}
      {error ? null : <AppText variant="bodyMedium">{`Left to pay this week: ${formatINR(dueIfTaken(s, take))}`}</AppText>}
      {!online ? <Banner>Needs internet.</Banner> : null}
      <Button title="Save" onPress={submit} loading={save.isPending} disabled={!online || !!error || take === now} full />
    </ScrollView>
  );
}
