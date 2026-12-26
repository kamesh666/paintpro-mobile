import { Linking, Pressable, Share, Switch, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useSites } from '@/data/repositories/sitesRepo';
import { useBusiness } from '@/features/business/useBusiness';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Banner } from '@/components/Chrome';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { generatePassword, loginMessage, whatsappTo, type Login } from './logic';

export const newPassword = () => generatePassword(Crypto.getRandomBytes);

export function InfoRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <AppText variant="caption">{label}</AppText>
      <AppText selectable style={{ fontSize: strong ? 18 : 16, lineHeight: strong ? 24 : 22, fontFamily: font.semibold }}>{value}</AppText>
    </View>
  );
}

/** The login to hand over. The only time a password can be seen: it is never saved in readable form. */
export function LoginCard({ login }: { login: Login }) {
  const toast = useToast();
  const text = loginMessage(login, useBusiness().name);
  return (
    <View style={{ gap: 12 }}>
      <Card padded style={{ gap: 12, marginHorizontal: 0 }}>
        <InfoRow label="Supervisor" value={login.name} />
        <InfoRow label="Login email" value={login.email} strong />
        <InfoRow label="Password" value={login.password} strong />
        <InfoRow label="Sites" value={login.sites} />
      </Card>
      <View style={{ marginHorizontal: -16 }}><Banner>Share the password now. It can’t be shown again later, but you can always set a new one.</Banner></View>
      <Button title="Send on WhatsApp" full onPress={() => Linking.openURL(whatsappTo(login.phone, text)).catch(() => toast.error('Couldn’t open WhatsApp', 'Use “Share or copy” instead.'))} />
      <Button title="Share or copy" icon="share" variant="secondary" full onPress={() => Share.share({ message: text }).catch(() => {})} />
    </View>
  );
}

export function PasswordBox({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Field label="Password for them" icon="lock" value={value} onChangeText={onChange} error={error} hint="8 or more characters. You can type your own."
        autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="no" maxLength={72} />
      <Button title="Make another password" icon="refresh" variant="secondary" compact onPress={() => onChange(newPassword())} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}

export function SitePicker({ all, setAll, ids, setIds, error }: { all: boolean; setAll: (v: boolean) => void; ids: string[]; setIds: (v: string[]) => void; error?: string }) {
  const { colors } = useTheme();
  const sites = useSites();
  // A finished site stays listed while it is ticked, so it can be unticked.
  const list = (sites.data ?? []).filter((s) => s.status !== 'Completed' || ids.includes(s.id));
  return (
    <Card padded style={{ gap: 8, marginHorizontal: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyMedium">All sites</AppText>
          <AppText variant="caption">Including sites you add later</AppText>
        </View>
        <Switch value={all} onValueChange={setAll} accessibilityLabel="All sites" trackColor={{ true: colors.acc, false: colors.line2 }} />
      </View>
      {!all ? list.map((s) => {
        const on = ids.includes(s.id);
        return (
          <Pressable key={s.id} onPress={() => setIds(on ? ids.filter((x) => x !== s.id) : [...ids, s.id])}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 8, borderRadius: radius.control, backgroundColor: on ? colors.accWash : 'transparent' }}>
            <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {on ? <Icon name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : null}
            </View>
            <AppText style={{ flex: 1 }}>{s.site_name}</AppText>
          </Pressable>
        );
      }) : null}
      {!all && !list.length ? <AppText variant="caption">No sites yet. Add a site first, or turn on All sites.</AppText> : null}
      {error ? <AppText variant="caption" tone="bad">{error}</AppText> : null}
    </Card>
  );
}
