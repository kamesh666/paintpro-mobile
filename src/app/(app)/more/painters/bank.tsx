import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/components/tabOrigins';
import { useRole } from '@/auth/AuthProvider';
import { useLabours } from '@/data/repositories/fieldRepos';
import { useBankDetails, useRemoveBankDetails, useSaveBankDetails, type BankRow } from '@/data/repositories/peopleRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Banner, NavBar } from '@/components/Chrome';
import { Field } from '@/components/Field';
import { ScreenSkeleton } from '@/components/Skeleton';
import { EmptyState } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { accountDigits, bankErrors, cleanIfsc, formFrom, isIfsc, lookupIfsc, toBankRow, type BankErrors, type BankForm } from '@/features/painters/bank';

/** Add or change a worker's bank account and UPI ID. Contractor only (RLS too), needs internet. */
export default function WorkerBankScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useRole();
  const { colors } = useTheme();
  const allowed = can('bank.view');
  const labours = useLabours();
  const bank = useBankDetails(id, allowed);
  const labour = labours.data?.find((l) => l.id === id);

  if (!allowed) return <Redirect href="/more/painters" />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar title="Bank details" />
      {/* Never show an empty form when loading failed: saving it would wipe what is there. */}
      {labour && bank.isSuccess ? <Form key={id} labourId={id} name={labour.name} saved={bank.data} />
        : bank.isError ? <EmptyState title="Couldn’t load bank details" body="Check your internet, then try again." action={<Button title="Try again" variant="secondary" onPress={() => { bank.refetch(); }} />} />
        : labours.isPending || bank.isPending ? <ScreenSkeleton /> : <EmptyState title="Painter not found" />}
    </KeyboardAvoidingView>
  );
}

function Form({ labourId, name, saved }: { labourId: string; name: string; saved: BankRow | null }) {
  const toast = useToast();
  const { online } = useSync();
  const save = useSaveBankDetails(labourId);
  const remove = useRemoveBankDetails(labourId);
  const [f, setF] = useState<BankForm>(() => formFrom(saved, name));
  const [errors, setErrors] = useState<BankErrors>({});
  const [lookup, setLookup] = useState<'idle' | 'checking' | 'found' | 'unknown'>('idle');
  const latestIfsc = useRef(f.ifsc);

  const set = (patch: Partial<BankForm>) => {
    setF((cur) => ({ ...cur, ...patch }));
    setErrors({});
  };

  const onIfsc = async (text: string) => {
    const ifsc = cleanIfsc(text);
    if (ifsc === latestIfsc.current) return;
    latestIfsc.current = ifsc;
    // The bank and branch belong to the old code.
    set({ ifsc, bank: '', branch: '' });
    if (!isIfsc(ifsc)) return setLookup('idle');
    setLookup('checking');
    const found = await lookupIfsc(ifsc);
    if (latestIfsc.current !== ifsc) return;
    setLookup(found ? 'found' : 'unknown');
    // Keep anything typed while it was looking.
    if (found) setF((cur) => ({ ...cur, bank: cur.bank || found.bank, branch: cur.branch || found.branch }));
  };

  const submit = () => {
    const e = bankErrors(f);
    setErrors(e);
    if (Object.keys(e).length) return;
    save.mutate(toBankRow(f), {
      onSuccess: () => { toast.ok(`${name}’s bank details saved`); goBack(); },
      onError: (err) => toast.error('Couldn’t save', (err as Error).message),
    });
  };

  const confirmRemove = () => Alert.alert('Remove bank details?', `${name}’s account and UPI ID will be deleted here and on the web. This can’t be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(undefined, {
      onSuccess: () => { toast.ok('Bank details removed'); goBack(); },
      onError: (err) => toast.error('Couldn’t remove', (err as Error).message),
    }) },
  ]);

  const busy = save.isPending || remove.isPending;
  const typed = { autoCorrect: false, autoComplete: 'off', importantForAutofill: 'no' } as const;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {!online ? <Banner>Needs internet. Bank details are never kept on this phone.</Banner> : null}
      <AppText variant="caption">{`For ${name}. Fill in the account, the UPI ID, or both. Supervisors can’t see these.`}</AppText>
      <Field label="Account holder" value={f.holder} onChangeText={(holder) => set({ holder })} autoCapitalize="words" placeholder="As printed on the passbook" error={errors.holder} {...typed} />
      <Field label="Account number" value={f.account} onChangeText={(v) => set({ account: accountDigits(v) })} keyboardType="number-pad" placeholder="9 to 18 digits" error={errors.account} {...typed} />
      <Field label="Account number again" value={f.confirm} onChangeText={(v) => set({ confirm: accountDigits(v) })} keyboardType="number-pad" contextMenuHidden placeholder="Type it a second time"
        error={errors.confirm ?? (f.confirm.length >= f.account.length && f.confirm !== f.account ? 'The two account numbers don’t match.' : undefined)} {...typed} />
      <Field label="IFSC" value={f.ifsc} onChangeText={onIfsc} autoCapitalize="characters" maxLength={14} placeholder="SBIN0001234" error={errors.ifsc}
        hint={lookup === 'checking' ? 'Finding the bank…' : lookup === 'found' ? 'Bank found. Check it matches the passbook.' : lookup === 'unknown' ? 'Couldn’t find this code. Check it, or type the bank yourself.' : 'Fills in the bank and branch for you.'} {...typed} />
      <Field label="Bank" value={f.bank} onChangeText={(bank) => set({ bank })} autoCapitalize="words" {...typed} />
      <Field label="Branch" value={f.branch} onChangeText={(branch) => set({ branch })} autoCapitalize="words" {...typed} />
      <Field label="UPI ID" value={f.upi} onChangeText={(upi) => set({ upi })} autoCapitalize="none" keyboardType="email-address" placeholder="name@okaxis" error={errors.upi}
        hint="Filled in for you when you pay by GPay or PhonePe." {...typed} />
      <Button title="Save bank details" onPress={submit} loading={save.isPending} disabled={!online || busy} full />
      {saved ? <Button title="Remove bank details" variant="ghost" onPress={confirmRemove} loading={remove.isPending} disabled={!online || busy} /> : null}
    </ScrollView>
  );
}
