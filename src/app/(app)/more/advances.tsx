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
  const [view, setView] = useState<'open' | 'settled'>('open');
  const [giveFor, setGiveFor] = useState<string | null | undefined>(params.give);

  const labours = data.data?.labours ?? [];
  const advances = data.data?.advances ?? [];
  const groups = useMemo(() => groupAdvances(advances, labours, view === 'settled'), [advances, labours, view]);
  const open = useMemo(() => groupAdvances(advances, labours, false), [advances, labours]);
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
                          {format(parseISO(a.date), 'd MMM')} · {a.payment_mode}{a.reason ? ` · ${a.reason}` : ''}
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
          Advances are taken back when you pay the week. Pick which ones on the painter's statement.
        </AppText>
      </Screen>
      {can('advances.give') ? <Fab label="Give advance" onPress={() => setGiveFor(null)} /> : null}
      <GiveSheet visible={giveFor !== undefined} presetLabourId={giveFor ?? null}
        labours={labours.filter(isActivePainter)} onClose={() => setGiveFor(undefined)} />
    </View>
  );
}

function GiveSheet({ visible, presetLabourId, labours, onClose }: {
  visible: boolean; presetLabourId: string | null; labours: { id: string; name: string; role: string }[]; onClose: () => void;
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLabourId(presetLabourId); setQ(''); setAmount(''); setReason(''); setMode('Cash');
    setDate(format(new Date(), 'yyyy-MM-dd')); setError(null);
  }, [visible, presetLabourId]);

  const chosen = labours.find((l) => l.id === labourId);
  const matches = labours.filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6);

  const submit = () => {
    const n = Number(amount);
    if (!chosen) return setError('Pick a painter.');
    if (!Number.isFinite(n) || n <= 0) return setError('Enter the amount given.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Date must be YYYY-MM-DD.');
    give.mutate({ labour_id: chosen.id, amount: Math.round(n), reason, payment_mode: mode, date }, {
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
        <Button title="Record advance" onPress={submit} loading={give.isPending} full />
      </ScrollView>
    </Sheet>
  );
}
