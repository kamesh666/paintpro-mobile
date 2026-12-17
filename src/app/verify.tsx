import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Chrome';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { CodeField, codeReady } from '@/features/auth/CodeField';

/** Signed in, two-step verification on: the authenticator app's code before anything opens. */
export default function VerifyScreen() {
  const { session, verifyMfa, signOut } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async (c = code) => {
    if (!codeReady(c) || busy) return;
    setError(null);
    setBusy(true);
    const r = await verifyMfa(c);
    setBusy(false);
    if (!r.ok) { setError(r.error); setCode(''); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 40, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.chipAccBg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="shield" size={28} color={colors.acc} />
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="largeTitle" accessibilityRole="header">Two-step verification</AppText>
          <AppText tone="ink2">Open your authenticator app and enter the 6-digit code for PaintPro{session?.user.email ? ` (${session.user.email})` : ''}.</AppText>
        </View>
        <CodeField label="Authenticator code" value={code} error={error} onSubmit={() => go()}
          onChange={(v) => { setCode(v); if (v.length === 6) go(v); }} />
        <Button title="Verify" icon="check" onPress={() => go()} loading={busy} disabled={!codeReady(code)} full />
        <Banner>Lost the phone with your authenticator? Add PaintPro again from the setup key you saved, or ask PaintPro support to switch two-step verification off.</Banner>
        <Button title="Sign out" variant="ghost" onPress={signOut} full />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
