import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, View, type TextInput } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { OptionRow } from '@/components/Controls';
import { Field } from '@/components/Field';
import { Icon, type IconName } from '@/components/Icon';
import { SetupFrame } from '@/components/SetupFrame';
import { Sheet } from '@/components/Sheet';
import { CURRENCIES, TRADES, check, firstBadStep, step1Schema, step2Schema, stepErrors, toSetup, tradeName, type OrgType, type SetupErrors, type SetupStep, type Step1, type Step2 } from '@/features/auth/signup';

const TITLES: Record<SetupStep, [string, string]> = {
  1: ['Let’s set up your business', 'First, who runs it?'],
  2: ['Create your login', 'You’ll sign in with this on the phone and on the web.'],
  3: ['Your business', 'Your crew and clients will see this name.'],
  4: ['Last few details', 'All optional. You can add or change these later in Business details.'],
};

/** Contractor sign-up, one short screen at a time: you, your login, your business, then optional details. */
export default function SignUpScreen() {
  const { signUpContractor } = useAuth();
  const { colors } = useTheme();
  const [step, setStep] = useState<SetupStep>(1);
  const [a, setA] = useState<Step1>({ fullName: '', phone: '', email: '', password: '', confirm: '' });
  const [b, setB] = useState<Step2>({ orgType: 'contractor', businessName: '', tradeCode: 'painting', city: '', gstin: '', license: '', yard: '', currency: '₹' });
  const [errors, setErrors] = useState<SetupErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const phone = useRef<ComponentRef<typeof TextInput>>(null);
  const password = useRef<ComponentRef<typeof TextInput>>(null);
  const confirm = useRef<ComponentRef<typeof TextInput>>(null);
  const gstin = useRef<ComponentRef<typeof TextInput>>(null);
  const license = useRef<ComponentRef<typeof TextInput>>(null);
  const yard = useRef<ComponentRef<typeof TextInput>>(null);

  const clear = (k: keyof SetupErrors) => { if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };
  const setOne = (k: keyof Step1) => (v: string) => { setA((f) => ({ ...f, [k]: v })); clear(k); };
  const setTwo = <K extends keyof Step2>(k: K, v: Step2[K]) => { setB((f) => ({ ...f, [k]: v })); clear(k); };

  const goTo = (s: SetupStep) => { Keyboard.dismiss(); setMessage(null); setStep(s); };
  const toSignIn = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const back = () => { if (busy) return; if (step === 1) toSignIn(); else goTo((step - 1) as SetupStep); };

  // Android back goes to the step before, not out of sign-up.
  useEffect(() => {
    if (step === 1 || created) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) { setMessage(null); setStep((s) => (s - 1) as SetupStep); }
      return true;
    });
    return () => sub.remove();
  }, [step, busy, created]);

  const next = () => {
    const e = stepErrors(step, a, b);
    setErrors(e);
    if (Object.keys(e).length === 0 && step < 4) goTo((step + 1) as SetupStep);
  };

  const create = async () => {
    if (busy) return;
    setMessage(null);
    const r1 = check(step1Schema, a);
    const r2 = check(step2Schema, b);
    if (!r1.ok || !r2.ok) {
      const bad = firstBadStep(a, b) ?? 4;
      setErrors(stepErrors(bad, a, b));
      return setStep(bad);
    }
    setErrors({});
    Keyboard.dismiss();
    setBusy(true);
    const r = await signUpContractor(r1.data.email, r1.data.password, toSetup(r1.data, r2.data));
    setBusy(false);
    if (r.ok) return;
    if (r.reason === 'confirm-email') return setCreated(true);
    if (r.reason === 'email-used') { setErrors({ email: r.error }); return setStep(2); }
    setMessage(r.error);
  };

  if (created) {
    return (
      <SetupFrame title="Check your email" subtitle={`Your account is ready. Open the link we sent to ${a.email.trim()}, then sign in to finish setting up.`}
        footer={<Button title="Go to sign in" onPress={toSignIn} full />}>
        <View style={[styles.doneIcon, { backgroundColor: colors.chipAccBg }]}><Icon name="mail" size={30} color={colors.acc} /></View>
      </SetupFrame>
    );
  }

  const typeCard = (t: OrgType, title: string, sub: string, icon: IconName) => {
    const on = b.orgType === t;
    return (
      <Pressable onPress={() => setTwo('orgType', t)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${sub}`}
        style={[styles.typeCard, { borderColor: on ? colors.acc : colors.line, borderWidth: on ? 2 : 1, padding: on ? 13 : 14, backgroundColor: on ? colors.chipAccBg : colors.surface }]}>
        <Icon name={icon} size={22} color={on ? colors.acc : colors.ink2} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontFamily: font.semibold, fontSize: 16, lineHeight: 21 }}>{title}</AppText>
          <AppText variant="caption">{sub}</AppText>
        </View>
        <View style={[styles.radio, { borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : 'transparent' }]}>
          {on ? <Icon name="check" size={13} color="#FFFFFF" strokeWidth={3} /> : null}
        </View>
      </Pressable>
    );
  };

  const [title, subtitle] = TITLES[step];
  return (
    <>
      <SetupFrame title={title} subtitle={subtitle} step={step} steps={4} onBack={back}
        action={step === 1 ? 'Sign in' : undefined} onAction={toSignIn}
        footer={(
          <>
            {message ? <AppText variant="caption" tone="bad" accessibilityRole="alert" style={{ paddingBottom: 6 }}>{message}</AppText> : null}
            {step < 4
              ? <Button title="Continue" onPress={next} full />
              : <Button title="Create my business" onPress={create} loading={busy} full />}
          </>
        )}>
        {step === 1 ? (
          <>
            <Field label="Your name" icon="user" value={a.fullName} onChangeText={setOne('fullName')} placeholder="e.g. Ravi Kumar"
              autoComplete="name" autoCapitalize="words" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => phone.current?.focus()} error={errors.fullName} />
            <Field ref={phone} label="Phone / WhatsApp number (optional)" icon="phone" value={a.phone} onChangeText={setOne('phone')} placeholder="+91 98400 12345"
              keyboardType="phone-pad" autoComplete="tel" returnKeyType="next" onSubmitEditing={next} error={errors.phone} />
            <View style={styles.safe}>
              <Icon name="shield" size={16} color={colors.ink3} />
              <AppText variant="caption" style={{ flex: 1 }}>Your business’s data is kept separate from every other account.</AppText>
            </View>
          </>
        ) : step === 2 ? (
          <>
            <Field label="Email" icon="mail" value={a.email} onChangeText={setOne('email')} placeholder="you@example.com"
              autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" returnKeyType="next" submitBehavior="submit"
              onSubmitEditing={() => password.current?.focus()} error={errors.email} />
            <Field ref={password} label="Password" icon="lock" password value={a.password} onChangeText={setOne('password')} placeholder="At least 6 characters"
              autoComplete="new-password" textContentType="newPassword" returnKeyType="next" submitBehavior="submit"
              onSubmitEditing={() => confirm.current?.focus()} error={errors.password} />
            <Field ref={confirm} label="Type it again" icon="lock" password value={a.confirm} onChangeText={setOne('confirm')} placeholder="Same password"
              autoComplete="new-password" textContentType="newPassword" returnKeyType="next" onSubmitEditing={next} error={errors.confirm} />
          </>
        ) : step === 3 ? (
          <>
            <Field label="Business name" icon="sites" value={b.businessName} onChangeText={(v) => setTwo('businessName', v)}
              placeholder="e.g. Sri Maha Painting Service" autoCapitalize="words" returnKeyType="done" error={errors.businessName} />
            <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="How do you work?">
              <AppText variant="label">How do you work?</AppText>
              {typeCard('contractor', 'Trade contractor', 'You do a trade with your own crew.', 'hammer')}
              {typeCard('builder', 'Engineer / builder', 'You run whole projects and bring in contractors.', 'engineers')}
            </View>
            {b.orgType === 'contractor' ? (
              <View style={{ gap: 6 }}>
                <AppText variant="label">Main trade</AppText>
                <Pressable onPress={() => { Keyboard.dismiss(); setTradeOpen(true); }} accessibilityRole="button" accessibilityLabel={`Main trade: ${tradeName(b.tradeCode)}. Change`}
                  style={[styles.select, { borderColor: colors.line, backgroundColor: colors.surface }]}>
                  <AppText style={{ flex: 1, fontSize: 16 }}>{tradeName(b.tradeCode)}</AppText>
                  <Icon name="chevronDown" size={18} color={colors.ink3} />
                </Pressable>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Field label="City" icon="pin" value={b.city} onChangeText={(v) => setTwo('city', v)} placeholder="e.g. Chennai, Tamil Nadu" autoCapitalize="words"
              returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => gstin.current?.focus()} error={errors.city} />
            <Field ref={gstin} label="GSTIN" icon="doc" value={b.gstin} onChangeText={(v) => setTwo('gstin', v.toUpperCase())} placeholder="33AAAAA0000A1Z5"
              autoCapitalize="characters" autoCorrect={false} maxLength={15} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => license.current?.focus()} error={errors.gstin} />
            <Field ref={license} label="Licence number" icon="badge" value={b.license} onChangeText={(v) => setTwo('license', v)} placeholder="LIC-TN-2024-890"
              autoCapitalize="characters" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => yard.current?.focus()} error={errors.license} />
            <Field ref={yard} label="Store / yard address" icon="box" value={b.yard} onChangeText={(v) => setTwo('yard', v)} placeholder="e.g. Yard No. 4, Industrial Area"
              returnKeyType="done" error={errors.yard} />
            <OptionRow label="Currency" options={CURRENCIES.map((c) => c.label)} value={CURRENCIES.find((c) => c.value === b.currency)?.label ?? CURRENCIES[0].label}
              onChange={(l) => setTwo('currency', CURRENCIES.find((c) => c.label === l)?.value ?? '₹')} />
          </>
        )}
      </SetupFrame>

      <Sheet scroll visible={tradeOpen} onClose={() => setTradeOpen(false)} title="Main trade">
        <View style={{ gap: 2 }}>
          {TRADES.map((t) => {
            const on = t.code === b.tradeCode;
            return (
              <Pressable key={t.code} onPress={() => { setTwo('tradeCode', t.code); setTradeOpen(false); }}
                accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.tradeRow, { backgroundColor: on ? colors.chipAccBg : pressed ? colors.wash2 : 'transparent' }]}>
                <AppText style={{ flex: 1, fontSize: 16, fontFamily: on ? font.semibold : font.regular }} tone={on ? 'acc' : 'ink'}>{t.name}</AppText>
                {on ? <Icon name="check" size={18} color={colors.acc} strokeWidth={2.4} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.tile },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  select: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tradeRow: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
  doneIcon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
