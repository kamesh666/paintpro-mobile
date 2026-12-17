import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';

/** After signing in with a reset code: choose a new password. */
export default function SetPasswordScreen() {
  const { setNewPassword, signOut } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    if (pw.length < 6) return setError('Use at least 6 characters.');
    if (pw !== again) return setError('Passwords don’t match.');
    setBusy(true);
    const r = await setNewPassword(pw);
    setBusy(false);
    if (!r.ok) setError(/same/i.test(r.error) ? 'That’s your current password. Choose a new one.' : r.error);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 40, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <AppText variant="largeTitle" accessibilityRole="header">Choose a new password</AppText>
          <AppText tone="ink2">You’re signed in. Set a new password for next time.</AppText>
        </View>
        <Field label="New password" icon="lock" password value={pw} onChangeText={setPw} placeholder="At least 6 characters"
          autoComplete="new-password" textContentType="newPassword" />
        <Field label="Confirm new password" icon="lock" password value={again} onChangeText={setAgain} placeholder="Re-enter password"
          autoComplete="new-password" textContentType="newPassword" onSubmitEditing={save} error={error} />
        <Button title="Save password" icon="check" onPress={save} loading={busy} full />
        <Button title="Skip for now" variant="ghost" onPress={() => setNewPassword(null)} full />
        <Button title="Sign out" variant="ghost" onPress={signOut} full />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
