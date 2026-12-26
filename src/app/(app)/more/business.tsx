import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Redirect } from 'expo-router';
import { goBack } from '@/components/tabOrigins';
import { useRole, useWorkspace } from '@/auth/AuthProvider';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Field } from '@/components/Field';
import { Banner, ModalBar } from '@/components/Chrome';
import { Card, SectionTitle } from '@/components/Surfaces';
import { FilterChips } from '@/components/Controls';
import { DEFAULT_TERMS, GSTIN_RE, IFSC_RE, PAN_RE, hasExtrasColumns, type Business } from '@/features/business/business';
import { useBusiness, useSaveBusiness } from '@/features/business/useBusiness';
import { useToast } from '@/components/Toast';
import { useServerFeatures } from '@/data/repositories/siteRepos';
import { useRadius, useSetRadius } from '@/data/repositories/checkinRepos';
import { RADIUS_CHOICES } from '@/features/attendance/checkins';
import { fmtDistance } from '@/features/sites/location';

/** Business details — the service provider's name, contact, GST, bank and quotation terms, printed on every PDF. */
export default function BusinessScreen() {
  const { can } = useRole();
  const current = useBusiness();
  if (!can('business.settings')) return <Redirect href="/more/settings" />;
  return <BusinessForm initial={current} />;
}

function BusinessForm({ initial }: { initial: Business }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { online } = useSync();
  const save = useSaveBusiness();
  const inDb = hasExtrasColumns(useWorkspace().profile);
  const [b, setB] = useState<Business>(initial);
  const [validity, setValidity] = useState(String(initial.validityDays));
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<Business>) => setB((x) => ({ ...x, ...p }));
  const setBank = (p: Partial<Business['bank']>) => setB((x) => ({ ...x, bank: { ...x.bank, ...p } }));

  const submit = () => {
    setError(null);
    const gstin = b.gstin.trim().toUpperCase();
    const pan = b.pan.trim().toUpperCase();
    const ifsc = b.bank.ifsc.trim().toUpperCase();
    if (b.name.trim().length < 2) return setError('Enter the business name.');
    if (b.phone && !/^[+\d][\d\s-]{6,}$/.test(b.phone.trim())) return setError('Mobile number looks wrong.');
    if (b.email && !/^\S+@\S+\.\S+$/.test(b.email.trim())) return setError('Email looks wrong.');
    if (gstin && !GSTIN_RE.test(gstin)) return setError('GSTIN should be 15 characters, like 33ABCDE1234F1Z5.');
    if (pan && !PAN_RE.test(pan)) return setError('PAN should be 10 characters, like ABCDE1234F.');
    if (gstin && pan && gstin.slice(2, 12) !== pan) return setError('The PAN doesn’t match the one inside the GSTIN.');
    if (ifsc && !IFSC_RE.test(ifsc)) return setError('IFSC should be 11 characters, like SBIN0001234.');
    const days = Number(validity);
    if (!Number.isInteger(days) || days < 1 || days > 365) return setError('Quote validity should be 1 to 365 days.');
    save.mutate({ ...b, gstin, pan, bank: { ...b.bank, ifsc }, validityDays: days }, {
      onSuccess: () => goBack(),
      onError: (e) => toast.error("Couldn't save", (e as Error).message),
    });
  };

  const section = (title: string, note: string | null, children: React.ReactNode) => (
    <View style={{ gap: 8 }}>
      <AppText variant="section" tone="ink3" style={{ paddingHorizontal: 20 }}>{title}</AppText>
      <Card padded style={{ gap: 12 }}>{children}</Card>
      {note ? <AppText variant="caption" style={{ paddingHorizontal: 20 }}>{note}</AppText> : null}
    </View>
  );
  const pair = (a: React.ReactNode, c: React.ReactNode) => <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}>{a}</View><View style={{ flex: 1 }}>{c}</View></View>;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ModalBar title="Business details" onCancel={() => goBack()} action={save.isPending ? 'Saving…' : 'Save'} onAction={submit} actionDisabled={!online || save.isPending} />
      <ScrollView contentContainerStyle={{ gap: 18, paddingTop: 8, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {!online ? <View style={{ paddingHorizontal: 16 }}><Banner>Needs internet to save business details.</Banner></View> : null}
        <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
          Printed at the top of quotations, invoices, salary slips, reports and the colour visualiser card.
        </AppText>

        {section('Business', null, <>
          <Field label="Business name" value={b.name} onChangeText={(v) => set({ name: v })} autoCapitalize="words" />
          <Field label="Owner / proprietor" value={b.owner} onChangeText={(v) => set({ owner: v })} autoCapitalize="words" />
          <Field label="Tagline" value={b.tagline} onChangeText={(v) => set({ tagline: v })} placeholder="Quality painting since 2010" />
          <Field label="Services" value={b.services} onChangeText={(v) => set({ services: v })} placeholder="Interior, exterior, texture, waterproofing" />
        </>)}

        {section('Contact', null, <>
          {pair(
            <Field label="Mobile" value={b.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" />,
            <Field label="Alternate mobile" value={b.altPhone} onChangeText={(v) => set({ altPhone: v })} keyboardType="phone-pad" />,
          )}
          <Field label="Email" value={b.email} onChangeText={(v) => set({ email: v })} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Website (optional)" value={b.website} onChangeText={(v) => set({ website: v })} autoCapitalize="none" placeholder="srimahapainting.in" />
          <Field label="Address" value={b.address} onChangeText={(v) => set({ address: v })} multiline />
          <Field label="State" value={b.state} onChangeText={(v) => set({ state: v })} placeholder="Tamil Nadu" autoCapitalize="words" />
        </>)}

        {section('Tax', 'GST rules ask for your GSTIN on quotations and invoices. SAC 995473 covers painting work.', <>
          <Field label="GSTIN" value={b.gstin} onChangeText={(v) => set({ gstin: v.toUpperCase() })} autoCapitalize="characters" placeholder="33ABCDE1234F1Z5" maxLength={15} />
          {pair(
            <Field label="PAN" value={b.pan} onChangeText={(v) => set({ pan: v.toUpperCase() })} autoCapitalize="characters" maxLength={10} />,
            <Field label="SAC code" value={b.sac} onChangeText={(v) => set({ sac: v })} keyboardType="number-pad" maxLength={8} />,
          )}
          <Field label="Licence no. (optional)" value={b.license} onChangeText={(v) => set({ license: v })} />
        </>)}

        {section('Payment details', 'Shown on quotations and invoices so clients can pay you directly.', <>
          <Field label="Account holder name" value={b.bank.holder} onChangeText={(v) => setBank({ holder: v })} autoCapitalize="words" />
          {pair(
            <Field label="Bank" value={b.bank.bank} onChangeText={(v) => setBank({ bank: v })} autoCapitalize="words" />,
            <Field label="Branch" value={b.bank.branch} onChangeText={(v) => setBank({ branch: v })} autoCapitalize="words" />,
          )}
          {pair(
            <Field label="Account number" value={b.bank.account} onChangeText={(v) => setBank({ account: v })} keyboardType="number-pad" />,
            <Field label="IFSC" value={b.bank.ifsc} onChangeText={(v) => setBank({ ifsc: v.toUpperCase() })} autoCapitalize="characters" maxLength={11} />,
          )}
          <Field label="UPI ID" value={b.upi} onChangeText={(v) => set({ upi: v })} autoCapitalize="none" placeholder="name@okaxis" />
        </>)}

        {section('Quotation', null, <>
          <Field label="Valid for (days)" value={validity} onChangeText={setValidity} keyboardType="number-pad" maxLength={3} />
          <Field label="Terms and conditions (one per line)" value={b.terms} onChangeText={(v) => set({ terms: v })} multiline />
          <AppText variant="label" tone="acc" onPress={() => set({ terms: DEFAULT_TERMS })} accessibilityRole="button">Reset to standard terms</AppText>
        </>)}

        <AwayDistance />

        <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
          {inDb
            ? 'All of these are saved to your account in the database, so they stay if you change or lose your phone.'
            : 'Name, owner, mobile, address, GSTIN, PAN, licence, tagline and services are shared with the web app. Email, website, state, bank, UPI and quotation terms are saved on this phone.'}
        </AppText>
        {error ? <AppText variant="caption" tone="bad" style={{ paddingHorizontal: 20 }}>{error}</AppText> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** How far from the site pin attendance can be marked before the contractor is alerted. Saves straight away. */
function AwayDistance() {
  const toast = useToast();
  const { online } = useSync();
  const features = useServerFeatures();
  const radius = useRadius();
  const setRadius = useSetRadius();
  if (features.data?.checkins !== true) return null;
  const pick = (v: string) => {
    const m = Number(v);
    if (m === radius) return;
    if (!online) return toast.error('Needs internet', 'Connect to change the distance.');
    setRadius.mutate(m, {
      onSuccess: () => toast.ok(`Away distance set to ${fmtDistance(m)}`, { body: 'Applies to attendance marked from now on.' }),
      onError: (e) => toast.error('Couldn’t change it', (e as Error).message),
    });
  };
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle title="Attendance location" />
      <AppText variant="caption" style={{ paddingHorizontal: 20 }}>
        When attendance is saved, the phone notes where it was. Further than this from the site pin, you get an alert.
      </AppText>
      <FilterChips label="Away distance" value={String(radius)} onChange={pick}
        options={RADIUS_CHOICES.map((m) => ({ value: String(m), label: fmtDistance(m) }))} />
    </View>
  );
}
