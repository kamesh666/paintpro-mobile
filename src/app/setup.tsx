import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Banner } from '@/components/Chrome';

/**
 * Signed in but no organization and no team invite: either a contractor who
 * confirmed their email after sign-up, or a supervisor whose invite isn't set up.
 */
export default function SetupScreen() {
  const { session, createBusiness, signOut, refresh } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const meta = (session?.user.user_metadata ?? {}) as { full_name?: string; business_name?: string; phone_number?: string };
  const [fullName, setFullName] = useState(meta.full_name ?? '');
  const [businessName, setBusinessName] = useState(meta.business_name ?? '');
  const [phone, setPhone] = useState(meta.phone_number ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (fullName.trim().length < 2 || businessName.trim().length < 2) return setError('Enter your name and business name.');
    setBusy(true);
    const r = await createBusiness({ fullName, businessName, phone });
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <AppText variant="largeTitle" accessibilityRole="header">Set up your business</AppText>
          <AppText tone="ink2">Signed in as {session?.user.email}. Add your business to start using PaintPro.</AppText>
        </View>
        <Banner>
          Supervisor? You don't need a business. Ask your contractor to invite {session?.user.email} from Settings → Team, then tap “Check again”.
        </Banner>
        <Field label="Your name" value={fullName} onChangeText={setFullName} />
        <Field label="Business name" value={businessName} onChangeText={setBusinessName} />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={error} />
        <Button title="Create business" onPress={submit} loading={busy} full />
        <Button title="Check again" variant="secondary" onPress={refresh} full />
        <Button title="Sign out" variant="ghost" onPress={signOut} full />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: 24, gap: 16 } });
