import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Banner, NavBar } from '@/components/Chrome';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { CodeField, codeReady } from '@/features/auth/CodeField';

const RESEND_S = 60;

/** Sign in with a 6-digit code sent to your email, or (mode=reset) reset a forgotten password the same way. */
export default function EmailCodeScreen() {
  const params = useLocalSearchParams<{ mode?: string; email?: string }>();
  const reset = params.mode === 'reset';
  const { sendEmailCode, verifyEmailCode } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState(params.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter the email you signed up with.');
    setBusy(true);
    const r = await sendEmailCode(email);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSentTo(email.trim().toLowerCase());
    setCode('');
    setWait(RESEND_S);
  };

  const verify = async (c = code) => {
    if (!sentTo || !codeReady(c)) return;
    setError(null);
    setBusy(true);
    const r = await verifyEmailCode(sentTo, c, reset);
    setBusy(false);
    if (!r.ok) setError(r.error);
    // On success the app moves on by itself (2FA, new password, or home).
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar transparent />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <AppText variant="largeTitle" accessibilityRole="header">{reset ? 'Reset your password' : 'Sign in with a code'}</AppText>
          <AppText tone="ink2">
            {sentTo ? `We sent a code to ${sentTo}. It works once and expires soon.`
              : reset ? 'We’ll email you a code. Enter it here, then choose a new password.' : 'No password needed: we’ll email you a 6-digit code.'}
          </AppText>
        </View>

        {!sentTo ? (
          <>
            <Field label="Email" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
              autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={send} error={error} />
            <Button title="Email me a code" icon="mail" onPress={send} loading={busy} full />
          </>
        ) : (
          <>
            <CodeField value={code} error={error} onSubmit={() => verify()}
              onChange={(v) => { setCode(v); if (v.length === 6) verify(v); }} />
            <Button title={reset ? 'Continue' : 'Sign in'} onPress={() => verify()} loading={busy} disabled={!codeReady(code)} full />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setSentTo(null); setError(null); }}>
                <AppText tone="acc" style={{ fontFamily: font.semibold }}>Change email</AppText>
              </Pressable>
              <Pressable accessibilityRole="button" hitSlop={8} disabled={wait > 0 || busy} onPress={send}>
                <AppText tone={wait > 0 ? 'ink3' : 'acc'} style={{ fontFamily: font.semibold }}>{wait > 0 ? `Send again in ${wait}s` : 'Send a new code'}</AppText>
              </Pressable>
            </View>
            <Banner>Can’t find it? Check spam, and that you typed the email you signed up with.</Banner>
          </>
        )}
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.back()} style={{ alignSelf: 'center', paddingTop: 8 }}>
          <AppText tone="acc" style={{ fontFamily: font.semibold }}>Use my password instead</AppText>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
