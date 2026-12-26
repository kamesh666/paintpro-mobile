import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { SetupFrame } from '@/components/SetupFrame';
import { radius } from '@/theme/tokens';

/**
 * Signed in but no organization and no team invite: either a contractor who
 * confirmed their email after sign-up, or a supervisor whose invite isn't set up.
 */
export default function SetupScreen() {
  const { session, createBusiness, signOut, refresh } = useAuth();
  const { colors } = useTheme();
  const meta = (session?.user.user_metadata ?? {}) as {
    full_name?: string; business_name?: string; phone_number?: string; org_type?: 'contractor' | 'builder'; trade_code?: string | null;
    trade_specialization?: string; primary_operating_hub?: string; gstin?: string; contractor_license?: string; depot_address?: string; currency?: string;
  };
  const [fullName, setFullName] = useState(meta.full_name ?? '');
  const [businessName, setBusinessName] = useState(meta.business_name ?? '');
  const [phone, setPhone] = useState(meta.phone_number ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (fullName.trim().length < 2 || businessName.trim().length < 2) return setError('Enter your name and business name.');
    setBusy(true);
    // What was entered at sign-up before the email was confirmed (trade, city, GSTIN, …) comes along.
    const r = await createBusiness({
      fullName, businessName, phone, orgType: meta.org_type, tradeCode: meta.trade_code, tradeSpecialization: meta.trade_specialization,
      city: meta.primary_operating_hub, gstin: meta.gstin, license: meta.contractor_license, yard: meta.depot_address, currency: meta.currency,
    });
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  return (
    <SetupFrame title="Set up your business" subtitle={`Signed in as ${session?.user.email ?? ''}. Check these details to start using PaintPro.`}
      action="Sign out" onAction={signOut}
      footer={(
        <>
          {error ? <AppText variant="caption" tone="bad" accessibilityRole="alert" style={{ paddingBottom: 6 }}>{error}</AppText> : null}
          <Button title="Create my business" onPress={submit} loading={busy} full />
        </>
      )}>
      <Field label="Your name" icon="user" value={fullName} onChangeText={setFullName} autoCapitalize="words" autoComplete="name" />
      <Field label="Business name" icon="sites" value={businessName} onChangeText={setBusinessName} autoCapitalize="words" />
      <Field label="Phone / WhatsApp number (optional)" icon="phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
      <View style={[styles.card, { backgroundColor: colors.surface, boxShadow: colors.shadow }]}>
        <AppText variant="title3">Are you a supervisor?</AppText>
        <AppText variant="caption">You don’t need a business. Ask your contractor to invite {session?.user.email} from Settings → Team, then check again.</AppText>
        <Button title="Check for my invite" variant="secondary" onPress={refresh} full />
      </View>
    </SetupFrame>
  );
}

const styles = StyleSheet.create({ card: { borderRadius: radius.card, padding: 16, gap: 10 } });
