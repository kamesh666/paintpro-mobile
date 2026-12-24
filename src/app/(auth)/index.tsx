import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Link, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font, moduleChip } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Banner } from '@/components/Chrome';

/** Sign in — matches the "Sign in" artboard. */
export default function SignInScreen() {
  const { signIn } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    const r = await signIn(email, password);
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  // Forgot password: an emailed code signs you in, then you choose a new password.
  const forgot = () => router.push({ pathname: '/code', params: { mode: 'reset', email: email.trim() } });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.hero, { paddingTop: insets.top + 24 }]}>
          <View style={styles.stripes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[moduleChip.people, moduleChip.sites, moduleChip.stock, moduleChip.money, moduleChip.colour].map((c) => (
              <View key={c} style={[styles.stripe, { backgroundColor: c }]} />
            ))}
          </View>
          <AppText variant="caption" style={{ color: '#B4C0D0' }}>Painting contractor's work book</AppText>
          <AppText style={styles.brand} accessibilityRole="header">PaintPro</AppText>
        </View>

        <View style={styles.form}>
          <AppText variant="title2" accessibilityRole="header">Sign in</AppText>
          {notice ? <Banner>{notice}</Banner> : null}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
            keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
            textContentType="password" returnKeyType="go" onSubmitEditing={submit} error={error} />
          <Pressable accessibilityRole="button" onPress={forgot} hitSlop={10} style={{ alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center' }}>
            <AppText variant="bodyMedium" tone="acc" style={{ fontSize: 14, fontFamily: font.semibold }}>Forgot password?</AppText>
          </Pressable>
          <Button title="Sign in" onPress={submit} loading={busy} full />
          <Button title="Email me a sign-in code" icon="mail" variant="secondary" full
            onPress={() => router.push({ pathname: '/code', params: { email: email.trim() } })} />
          <View style={styles.or}>
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
            <AppText variant="caption">or</AppText>
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
          </View>
          <Link href="/join-team" asChild>
            <Button title="I'm a supervisor joining a team" variant="secondary" full />
          </Link>
        </View>

        <View style={[styles.foot, { paddingBottom: insets.bottom + 24 }]}>
          <AppText variant="caption" style={{ textAlign: 'center' }}>New contractor? </AppText>
          <Link href="/sign-up" accessibilityRole="link">
            <AppText variant="caption" tone="acc" style={{ fontFamily: font.semibold }}>Create your business account</AppText>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 260, backgroundColor: '#142033', justifyContent: 'flex-end', paddingHorizontal: 24, paddingBottom: 28, overflow: 'hidden' },
  stripes: { position: 'absolute', top: 64, right: -20, flexDirection: 'row', gap: 6, transform: [{ rotate: '-8deg' }] },
  stripe: { width: 34, height: 130, borderRadius: 4 },
  brand: { fontSize: 40, lineHeight: 44, fontFamily: font.bold, color: '#FFFFFF', letterSpacing: -0.4 },
  form: { paddingHorizontal: 24, paddingTop: 28, gap: 16 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { flex: 1, height: 1 },
  foot: { marginTop: 'auto', paddingTop: 24, paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
});
