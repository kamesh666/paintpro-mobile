import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useGiveAdvance } from '@/data/repositories/peopleRepos';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { WeekPicker } from '@/components/WeekPicker';
import { newAdvanceWeeks, weekName } from '@/features/pay/takeBack';
import { weekOverview } from '@/features/pay/logic';
import { advanceDay, advanceWeek, calculateWeekRange } from '@shared/lib/calculators/payroll-calculator';
import { Fab, OptionRow, SearchField } from '@/components/Controls';
import { NavBar, Screen, Segmented } from '@/components/Chrome';
import { Avatar, EmptyState, FigureGrid, ListGroup } from '@/components/Surfaces';
import { groupAdvances, isActivePainter } from '@/features/painters/logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const MODES = ['Cash', 'PhonePe', 'GPay'] as const;

/** Advances — the "Advances" artboard. Giving one works offline. */
export default function AdvancesScreen() {
  const params = useLocalSearchParams<{ give?: string }>();
  const { colors } = useTheme();
  const { can } = useRole();
  const data = useTodayData();
  const today = format(new Date(), 'yyyy-MM-dd');
  const [view, setView] = useState<'open' | 'settled'>('open');
  const [giveFor, setGiveFor] = useState<string | null | undefined>(params.give);

  const labours = data.data?.labours ?? [];
  const advances = data.data?.advances ?? [];
  const groups = useMemo(() => groupAdvances(advances, labours, view === 'settled'), [advances, labours, view]);
  const open = useMemo(() => groupAdvances(advances, labours, false), [advances, labours]);
  /** Already fully paid for that day's week: an advance taken back then would never come off. */
  const paidUp = (labourId: string, date: string) => {
    const d = data.data;
    if (!d?.payments) return false; // a supervisor can't see payments
    const w = calculateWeekRange(date);
    const s = weekOverview({ labours: d.labours.filter((l) => l.id === labourId), weekStart: w.weekStartDate, weekEnd: w.weekEndDate, attendance: d.attendance, advances: d.advances, payments: d.payments })
      .overview.statements[0];
    return !!s && s.amountPaid > 0 && s.isFullySettled;
  };
  const openCount = open.reduce((s, g) => s + g.items.length, 0);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <NavBar transparent />
        <AppText variant="largeTitle" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>Advances</AppText>
        <FigureGrid figures={[
          { label: 'Still to recover', value: formatINR(open.reduce((s, g) => s + g.total, 0)), tone: 'warn' },
          { label: 'Painters owing', value: String(open.length) },
        ]} />
        <View style={{ paddingHorizontal: 16, flexDirection: 'row' }}>
          <Segmented label="Show" value={view} onChange={setView}
            options={[{ value: 'open', label: `Open ${openCount}` }, { value: 'settled', label: 'Settled' }]} />
        </View>
        {data.isPending ? <ListSkeleton />
          : groups.length === 0 ? <EmptyState title={view === 'open' ? 'Nothing to recover' : 'No settled advances yet'} />
          : (
            <ListGroup>
              {groups.map((g) => (
                <View key={g.labourId} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}
                  accessible accessibilityLabel={`${g.name}, ${formatINR(g.total)}, ${g.items.length} ${g.items.length === 1 ? 'advance' : 'advances'}`}>
                  <Avatar label={initials(g.name)} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <AppText variant="bodyMedium">{g.name}</AppText>
                      <AppText variant="title3" numeric>{formatINR(g.total)}</AppText>
                    </View>
                    {g.items.map((a) => (
                      <View key={a.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                          {format(parseISO(a.date), 'd MMM')} · {a.payment_mode}{!a.is_settled && advanceDay(a) !== a.date ? ` · comes off ${weekName(advanceWeek(a), today).toLowerCase()}` : ''}{a.reason ? ` · ${a.reason}` : ''}
                        </AppText>
                        <AppText variant="caption" numeric>{formatINR(Number(a.amount))}</AppText>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </ListGroup>
          )}
        <AppText variant="caption" style={{ paddingHorizontal: 16, paddingBottom: 72 }}>
          An advance comes off the week it was given, unless you choose a later one. The owner can change the week on the painter’s pay screen.
        </AppText>
      </Screen>
      {can('advances.give') ? <Fab label="Give advance" onPress={() => setGiveFor(null)} /> : null}
      <GiveSheet visible={giveFor !== undefined} presetLabourId={giveFor ?? null}
        labours={labours.filter(isActivePainter)} paidUp={paidUp} onClose={() => setGiveFor(undefined)} />
    </View>
  );
}

function GiveSheet({ visible, presetLabourId, labours, paidUp, onClose }: {
  paidUp: (labourId: string, date: string) => boolean; visible: boolean; presetLabourId: string | null; labours: { id: string; name: string; role: string }[]; onClose: () => void;
}) {
  const toast = useToast();
  const { colors } = useTheme();
  const give = useGiveAdvance();
  const [labourId, setLabourId] = useState<string | null>(presetLabourId);
  const [q, setQ] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]>('Cash');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [later, setLater] = useState(0); // weeks after the one it is given in
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLabourId(presetLabourId); setQ(''); setAmount(''); setReason(''); setMode('Cash'); setLater(0);
    setDate(format(new Date(), 'yyyy-MM-dd')); setError(null);
  }, [visible, presetLabourId]);

  const chosen = labours.find((l) => l.id === labourId);
  const matches = labours.filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6);

  const goodDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));
  const weeks = goodDate ? newAdvanceWeeks(date) : [];
  const alreadyPaid = later === 0 && goodDate && !!chosen && paidUp(chosen.id, date);

  const submit = () => {
    const n = Number(amount);
    if (!chosen) return setError('Pick a painter.');
    if (!Number.isFinite(n) || n <= 0) return setError('Enter the amount given.');
    if (!goodDate) return setError('Date must be YYYY-MM-DD.');
    give.mutate({ labour_id: chosen.id, amount: Math.round(n), reason, payment_mode: mode, date, deduct_week: later ? weeks[later] : undefined }, {
      onSuccess: (r) => {
        onClose();
        toast.ok(`Advance of ${formatINR(Math.round(n))} to ${chosen.name}`, { body: r.offline ? 'Saved on this phone; it uploads when you’re online.' : undefined, undo: r.undo });
      },
      onError: (e) => setError((e as Error).message),
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Give advance">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
        {chosen ? (
          <Pressable onPress={() => setLabourId(null)} accessibilityRole="button" accessibilityLabel={`Painter: ${chosen.name}. Change`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.control, backgroundColor: colors.wash }}>
            <Avatar label={initials(chosen.name)} />
            <View style={{ flex: 1 }}><AppText variant="bodyMedium">{chosen.name}</AppText><AppText variant="caption">{chosen.role}</AppText></View>
            <AppText variant="label" tone="acc">Change</AppText>
          </Pressable>
        ) : (
          <View style={{ gap: 6 }}>
            <SearchField value={q} onChange={setQ} placeholder="Find painter" />
            {matches.map((l) => (
              <Pressable key={l.id} onPress={() => setLabourId(l.id)} accessibilityRole="button"
                style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }}>
                <Avatar label={initials(l.name)} size={32} />
                <AppText variant="bodyMedium">{l.name}</AppText>
              </Pressable>
            ))}
          </View>
        )}
        <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" />
        <OptionRow label="Paid by" options={MODES} value={mode} onChange={setMode} />
        <Field label="Reason" value={reason} onChangeText={setReason} placeholder="Optional, e.g. rent, travel" />
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} error={error} />
        {weeks.length ? (
          <View style={{ gap: 6 }}>
            <AppText variant="label">Take back from</AppText>
            <WeekPicker label="Take back from" weeks={weeks} value={weeks[later]} today={format(new Date(), 'yyyy-MM-dd')} onChange={(w) => setLater(weeks.indexOf(w))} />
            {alreadyPaid ? <AppText variant="caption" tone="bad">{chosen.name} is already fully paid for this week. Choose a later week, or this advance won’t come off their pay.</AppText> : null}
          </View>
        ) : null}
        <Button title="Record advance" onPress={submit} loading={give.isPending} full />
      </ScrollView>
    </Sheet>
  );
}
