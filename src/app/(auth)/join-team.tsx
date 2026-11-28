import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { NavBar } from '@/components/Chrome';
import { Icon } from '@/components/Icon';

/**
 * Join a team — matches the "Join a team" artboard. The contractor normally
 * creates the supervisor login (Settings → Team, manage-supervisor function),
 * so this signs in first and only registers when no login exists yet.
 */
export default function JoinTeamScreen() {
  const { joinTeam } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.trim()) return setError('Enter the email your contractor invited.');
    if (password.length < 8) return setError('Use at least 8 characters.');
    setBusy(true);
    const r = await joinTeam(email, password);
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  const can = ['Mark attendance and plan the crew', 'Add materials, expenses and site photos'];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar transparent />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <View>
          <AppText variant="largeTitle" accessibilityRole="header">Join your contractor's team</AppText>
          <AppText tone="ink2" style={{ marginTop: 8 }}>
            Use the email your contractor invited. You'll see only the sites they've given you.
          </AppText>
        </View>
        <Field label="Invited email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
          hint="The one your contractor gave you, or a new one (8+ characters)." error={error} onSubmitEditing={submit} />
        <View style={{ gap: 8 }}>
          <AppText variant="label">You'll be able to</AppText>
          {can.map((t) => (
            <View key={t} style={styles.li}>
              <Icon name="check" size={18} color={colors.ok} strokeWidth={2.2} />
              <AppText style={{ fontSize: 14, flex: 1 }}>{t}</AppText>
            </View>
          ))}
          <View style={styles.li}>
            <AppText tone="ink3" style={{ width: 18, textAlign: 'center' }} accessibilityElementsHidden>–</AppText>
            <AppText tone="ink2" style={{ fontSize: 14, flex: 1 }}>Pay, client payments and bank details stay with the contractor</AppText>
          </View>
        </View>
        <Button title="Join team" onPress={submit} loading={busy} full style={{ marginTop: 8 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 8, gap: 20 },
  li: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
});
