import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Chrome';
import { Button } from '@/components/Button';
import { FilterChips, Segmented } from '@/components/Controls';
import { Field } from '@/components/Field';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { CURRENCIES, TRADES, check, step1Schema, step2Schema, toSetup, tradeName, type Errors, type OrgType, type Step1, type Step2 } from '@/features/auth/signup';

/** Contractor sign-up in two steps, as on the web: you and your login, then your business. */
export default function SignUpScreen() {
  const { signUpContractor } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<1 | 2>(1);
  const [a, setA] = useState<Step1>({ fullName: '', phone: '', email: '', password: '', confirm: '' });
  const [b, setB] = useState<Step2>({ orgType: 'contractor', businessName: '', tradeCode: 'painting', city: '', gstin: '', license: '', yard: '', currency: '₹' });
  const [errA, setErrA] = useState<Errors<Step1>>({});
  const [errB, setErrB] = useState<Errors<Step2>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);

  const setOne = (k: keyof Step1) => (v: string) => { setA((f) => ({ ...f, [k]: v })); if (errA[k]) setErrA((e) => ({ ...e, [k]: undefined })); };
  const setTwo = <K extends keyof Step2>(k: K, v: Step2[K]) => { setB((f) => ({ ...f, [k]: v })); if (errB[k]) setErrB((e) => ({ ...e, [k]: undefined })); };

  // Android back on step 2 goes to step 1, not out of sign-up.
  useEffect(() => {
    if (step !== 2) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setStep(1); return true; });
    return () => sub.remove();
  }, [step]);

  const next = () => {
    setMessage(null);
    const r = check(step1Schema, a);
    if (!r.ok) return setErrA(r.errors);
    setErrA({});
    setStep(2);
  };

  const create = async () => {
    setMessage(null);
    const r1 = check(step1Schema, a);
    if (!r1.ok) { setErrA(r1.errors); return setStep(1); }
    const r2 = check(step2Schema, b);
    if (!r2.ok) return setErrB(r2.errors);
    setErrB({});
    setBusy(true);
    const r = await signUpContractor(r1.data.email, r1.data.password, toSetup(r1.data, r2.data));
    setBusy(false);
    if (!r.ok) setMessage(r.error);
  };

  const typeCard = (t: OrgType, title: string, sub: string, icon: IconName) => {
    const on = b.orgType === t;
    return (
      <Pressable onPress={() => setTwo('orgType', t)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${sub}`}
        style={[styles.typeCard, { borderColor: on ? colors.acc : colors.line2, borderWidth: on ? 2 : 1, padding: on ? 11 : 12, backgroundColor: on ? colors.chipAccBg : colors.surface }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name={icon} size={17} color={on ? colors.acc : colors.ink2} />
          <AppText style={{ flex: 1, fontFamily: font.semibold, fontSize: 14 }} tone={on ? 'acc' : 'ink'} numberOfLines={1}>{title}</AppText>
          <View style={[styles.radio, { borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : 'transparent' }]}>
            {on ? <Icon name="check" size={11} color="#FFFFFF" strokeWidth={3} /> : null}
          </View>
        </View>
        <AppText variant="caption" style={{ fontSize: 12, lineHeight: 16 }}>{sub}</AppText>
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        {/* Brand panel, as the web's dark side card */}
        <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={styles.logo}><Icon name="sites" size={22} color="#FFFFFF" /></View>
            <View>
              <AppText style={styles.brand}>PaintPro</AppText>
              <AppText style={styles.brandSub}>For construction contractors</AppText>
            </View>
          </View>
          <AppText style={styles.pitch}>Plan every stage, pay the crew right on Saturday, and see which jobs make money.</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="shield" size={13} color="#A1A1A6" />
            <AppText style={styles.safe}>Your business’s data is kept separate from every other account.</AppText>
          </View>
        </View>

        <View style={[styles.panel, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
          <View style={{ marginHorizontal: -16 }}>
            <Segmented label="Sign in or set up" value="setup" onChange={(v) => { if (v === 'signin') router.replace('/'); }}
              options={[{ value: 'signin', label: 'Sign in' }, { value: 'setup', label: 'Set up your business' }]} />
          </View>

          <View style={[styles.stepCard, { backgroundColor: colors.wash2, borderColor: colors.chipAccBg }]}
            accessibilityLabel={`Step ${step} of 2: ${step === 1 ? 'You and your login' : 'Your business'}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.stepDot, { backgroundColor: colors.acc }]}><AppText style={styles.stepNum}>{step}</AppText></View>
              <AppText tone="acc" style={{ flex: 1, fontFamily: font.semibold, fontSize: 14 }}>Step {step}: {step === 1 ? 'You and your login' : 'Your business'}</AppText>
              <AppText tone="acc" style={{ fontSize: 12, fontFamily: font.medium }}>Step {step} of 2</AppText>
            </View>
            <View style={[styles.track, { backgroundColor: colors.line }]}>
              <View style={[styles.fill, { width: step === 1 ? '50%' : '100%', backgroundColor: colors.acc }]} />
            </View>
          </View>

          {message ? <Banner>{message}</Banner> : null}

          {step === 1 ? (
            <View style={{ gap: 14 }}>
              <Field label="Your name *" icon="user" value={a.fullName} onChangeText={setOne('fullName')} placeholder="e.g. Kamesh Anandhan"
                autoComplete="name" autoCapitalize="words" error={errA.fullName} />
              <Field label="Phone / WhatsApp number" icon="phone" value={a.phone} onChangeText={setOne('phone')} placeholder="+91 98400 12345"
                keyboardType="phone-pad" autoComplete="tel" error={errA.phone} />
              <Field label="Email *" icon="mail" value={a.email} onChangeText={setOne('email')} placeholder="you@example.com"
                autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={errA.email} />
              <Field label="Password *" icon="lock" password value={a.password} onChangeText={setOne('password')} placeholder="At least 6 characters"
                autoComplete="new-password" textContentType="newPassword" error={errA.password} />
              <Field label="Confirm password *" icon="lock" password value={a.confirm} onChangeText={setOne('confirm')} placeholder="Re-enter password"
                autoComplete="new-password" textContentType="newPassword" returnKeyType="next" onSubmitEditing={next} error={errA.confirm} />
              <Button title="Next: your business" icon="arrowRight" onPress={next} full />
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="How do you work?">
                <AppText variant="label">How do you work? *</AppText>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {typeCard('contractor', 'Trade contractor', 'You do a trade with your own crew, on your own jobs or for builders.', 'hammer')}
                  {typeCard('builder', 'Engineer / builder', 'You run whole projects and bring in trade contractors.', 'sites')}
                </View>
              </View>
              <Field label="Business name *" icon="sites" value={b.businessName} onChangeText={(v) => setTwo('businessName', v)}
                placeholder="e.g. Sri Maha Painting Service" autoCapitalize="words" error={errB.businessName} />
              {b.orgType === 'contractor' ? (
                <View style={{ gap: 6 }}>
                  <AppText variant="label">Main trade</AppText>
                  <Pressable onPress={() => setTradeOpen(true)} accessibilityRole="button" accessibilityLabel={`Main trade: ${tradeName(b.tradeCode)}. Change`}
                    style={[styles.select, { borderColor: colors.line, backgroundColor: colors.surface }]}>
                    <Icon name="hammer" size={18} color={colors.ink3} />
                    <AppText style={{ flex: 1, fontSize: 16 }}>{tradeName(b.tradeCode)}</AppText>
                    <Icon name="chevronRight" size={16} color={colors.ink3} />
                  </Pressable>
                </View>
              ) : null}
              <Field label="City" icon="pin" value={b.city} onChangeText={(v) => setTwo('city', v)} placeholder="e.g. Chennai, Tamil Nadu" autoCapitalize="words" />
              <Field label="GSTIN (optional)" icon="doc" value={b.gstin} onChangeText={(v) => setTwo('gstin', v.toUpperCase())} placeholder="33AAAAA0000A1Z5"
                autoCapitalize="characters" maxLength={15} error={errB.gstin} />
              <Field label="Licence number (optional)" icon="badge" value={b.license} onChangeText={(v) => setTwo('license', v)} placeholder="LIC-TN-2024-890" autoCapitalize="characters" />
              <Field label="Store / yard address (optional)" icon="box" value={b.yard} onChangeText={(v) => setTwo('yard', v)} placeholder="e.g. Yard No. 4, Industrial Area" />
              <View style={{ gap: 6 }}>
                <AppText variant="label">Currency</AppText>
                <View style={{ marginHorizontal: -16 }}>
                  <FilterChips label="Currency" value={b.currency} onChange={(v) => setTwo('currency', v)} options={CURRENCIES.map((c) => ({ value: c.value, label: c.label }))} />
                </View>
              </View>
              <View style={[styles.note, { backgroundColor: colors.wash2, borderColor: colors.chipAccBg }]}>
                <Icon name="sparkle" size={16} color={colors.acc} />
                <AppText variant="caption" style={{ flex: 1 }}>Workers’ wages and rates are set on each project, so you don’t enter them here. You can change these details later in Business details.</AppText>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Back" icon="arrowLeft" variant="secondary" onPress={() => setStep(1)} />
                <Button title="Create my business" icon="check" onPress={create} loading={busy} style={{ flex: 1 }} />
              </View>
            </View>
          )}
        </View>
      </ScrollView>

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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#1C1C1E', paddingHorizontal: 22, paddingBottom: 44, gap: 14 },
  logo: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#0A84FF', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#FFFFFF', fontSize: 22, lineHeight: 26, fontFamily: font.bold },
  brandSub: { color: '#A1A1A6', fontSize: 12.5 },
  pitch: { color: '#FFFFFF', fontSize: 19, lineHeight: 25, fontFamily: font.bold },
  safe: { color: '#A1A1A6', fontSize: 12, flex: 1 },
  panel: { marginHorizontal: 12, marginTop: -26, borderRadius: 22, padding: 16, gap: 16 },
  stepCard: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 10 },
  stepDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stepNum: { color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontFamily: font.bold },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  typeCard: { flex: 1, borderRadius: radius.control, gap: 4 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  select: { minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  tradeRow: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
});
