import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Banner, NavBar } from '@/components/Chrome';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name'),
  businessName: z.string().trim().min(2, 'Enter your business name'),
  phone: z.string().trim().regex(/^[0-9+\s-]{10,15}$/, 'Enter a 10-digit mobile number').or(z.literal('')),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
});
type Form = z.infer<typeof schema>;

/** Contractor sign-up: creates the auth user, the organization and the profile (guide §8). */
export default function SignUpScreen() {
  const { signUpContractor } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<Form>({ fullName: '', businessName: '', phone: '', email: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof Form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setMessage(null);
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const e: Partial<Record<keyof Form, string>> = {};
      for (const issue of parsed.error.issues) e[issue.path[0] as keyof Form] ??= issue.message;
      return setErrors(e);
    }
    setErrors({});
    setBusy(true);
    const r = await signUpContractor(parsed.data.email, parsed.data.password, parsed.data);
    setBusy(false);
    if (!r.ok) setMessage(r.error);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar transparent />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <AppText variant="largeTitle" accessibilityRole="header">Create your business account</AppText>
        {message ? <Banner>{message}</Banner> : null}
        <Field label="Your name" value={form.fullName} onChangeText={set('fullName')} autoComplete="name" error={errors.fullName} />
        <Field label="Business name" value={form.businessName} onChangeText={set('businessName')} error={errors.businessName} />
        <Field label="Mobile number" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" error={errors.phone} />
        <Field label="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={errors.email} />
        <Field label="Password" value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" error={errors.password} />
        <View style={{ marginTop: 8 }}>
          <Button title="Create account" onPress={submit} loading={busy} full />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: 24, paddingTop: 8, gap: 16 } });
