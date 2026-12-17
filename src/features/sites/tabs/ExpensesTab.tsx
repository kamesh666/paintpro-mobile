import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useAddExpense, useServerFeatures, useSiteLedger } from '@/data/repositories/siteRepos';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { OptionRow } from '@/components/Controls';
import { ActionBar, Screen } from '@/components/Chrome';
import { EmptyState, FigureGrid, ListGroup, ListRow } from '@/components/Surfaces';
import { EXPENSE_CATEGORIES, expenseLabel, type SiteRow } from '../logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

export function ExpensesTab({ site }: { site: SiteRow }) {
  const { can } = useRole();
  const ledger = useSiteLedger();
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => (ledger.data?.expenses ?? []).filter((e) => e.site_id === site.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)), [ledger.data, site.id]);
  const month = format(new Date(), 'yyyy-MM');
  const total = rows.reduce((s, e) => s + Number(e.amount), 0);
  const thisMonth = rows.filter((e) => e.date.startsWith(month)).reduce((s, e) => s + Number(e.amount), 0);

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 24 }}>
        <FigureGrid figures={[{ label: 'All expenses', value: formatINR(total) }, { label: 'This month', value: formatINR(thisMonth) }]} />
        {ledger.isPending ? <ListSkeleton /> : rows.length === 0 ? <EmptyState title="No expenses yet" body="Tea, transport, tools: tap + to add." /> : (
          <ListGroup>
            {rows.map((e) => (
              <ListRow key={e.id} title={e.item_description}
                subtitle={`${expenseLabel(e.category)} · ${e.payment_mode} · ${format(parseISO(e.date), 'd MMM')}${e.receipt_photo_url ? ' · receipt' : ''}`}
                right={<AppText variant="title3" numeric>{formatINR(Number(e.amount))}</AppText>} />
            ))}
          </ListGroup>
        )}
      </Screen>
      {can('field.add') ? <ActionBar><Button title="Add expense" icon="plus" style={{ flex: 1 }} onPress={() => setAdding(true)} /></ActionBar> : null}
      <AddExpenseSheet site={site} visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

const MODES = ['Cash', 'GPay', 'PhonePe'] as const;

/** Add expense — the "Add expense" artboard: big amount, category chips, paid by, receipt photo. */
function AddExpenseSheet({ site, visible, onClose }: { site: SiteRow; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const { colors } = useTheme();
  const add = useAddExpense();
  const features = useServerFeatures();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Tea_Snacks');
  const [what, setWhat] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]>('Cash');
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canAttach = features.data?.storage === true;

  const snap = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast.error('Camera not allowed', 'Allow camera access in your phone settings to photograph receipts.');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) setReceipt(r.assets[0].uri);
  };

  const submit = () => {
    const n = Number(amount.replace(/[,₹\s]/g, ''));
    if (!(n > 0)) return setError('Enter the amount.');
    const label = EXPENSE_CATEGORIES.find((c) => c.value === category)?.label ?? 'Expense';
    add.mutate({ site_id: site.id, date: format(new Date(), 'yyyy-MM-dd'), category, item_description: what.trim() || label,
      amount: Math.round(n * 100) / 100, payment_mode: mode, receiptUri: canAttach ? receipt : null }, {
      onSuccess: (r) => {
        setAmount(''); setWhat(''); setReceipt(null); setError(null); onClose();
        toast.ok('Expense added', { body: r.offline ? 'Saved on this phone; it uploads when you’re back online.' : undefined, undo: r.undo });
      },
      onError: (e) => setError((e as Error).message),
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="title2" accessibilityRole="header">Add expense</AppText>
          <AppText variant="caption">{site.site_name} · Today</AppText>
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="label">Amount</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', height: 56, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.control, paddingHorizontal: 12 }}>
            <AppText style={{ fontSize: 28, color: colors.ink3, marginRight: 6 }}>₹</AppText>
            <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" accessibilityLabel="Amount in rupees" autoFocus
              style={{ flex: 1, fontSize: 28, fontFamily: font.semibold, color: colors.ink }} maxFontSizeMultiplier={1.2} />
          </View>
        </View>
        <OptionRow label="Category" options={EXPENSE_CATEGORIES.map((c) => c.label)}
          value={EXPENSE_CATEGORIES.find((c) => c.value === category)?.label ?? 'Other'}
          onChange={(l) => setCategory(EXPENSE_CATEGORIES.find((c) => c.label === l)?.value ?? 'Miscellaneous')} />
        <Field label="What for" value={what} onChangeText={setWhat} placeholder="e.g. Auto for ladders from depot" />
        <OptionRow label="Paid by" options={MODES} value={mode} onChange={setMode} />
        {canAttach ? (
          receipt ? (
            <Pressable onPress={snap} accessibilityRole="button" accessibilityLabel="Retake receipt photo"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Image source={{ uri: receipt }} style={{ width: 64, height: 64, borderRadius: 6 }} contentFit="cover" />
              <AppText variant="bodyMedium" tone="acc">Retake receipt</AppText>
            </Pressable>
          ) : (
            <Pressable onPress={snap} accessibilityRole="button"
              style={{ height: 64, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line2, borderRadius: 8, backgroundColor: colors.wash,
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <Icon name="camera" color={colors.accInk} />
              <AppText variant="bodyMedium" tone="acc">Photo of receipt</AppText>
            </Pressable>
          )
        ) : (
          <AppText variant="caption">Receipt photos switch on once the storage update is applied to the database.</AppText>
        )}
        {error ? <AppText variant="caption" tone="bad">{error}</AppText> : null}
        <Button title="Save expense" onPress={submit} loading={add.isPending} full />
      </ScrollView>
    </Sheet>
  );
}
