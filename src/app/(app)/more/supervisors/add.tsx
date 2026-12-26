import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Redirect } from 'expo-router';
import { goBack } from '@/components/tabOrigins';
import { useRole } from '@/auth/AuthProvider';
import { useTeamAction } from '@/data/repositories/phase3Repos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Banner, NavBar } from '@/components/Chrome';
import { Field } from '@/components/Field';
import { useToast } from '@/components/Toast';
import { siteSummary, supervisorErrors, type Login, type SupervisorErrors, type SupervisorForm } from '@/features/team/logic';
import { LoginCard, PasswordBox, SitePicker, newPassword } from '@/features/team/parts';

/** Create a supervisor's login, then show it once to pass on. Owner only, needs internet. */
export default function AddSupervisorScreen() {
  const { can } = useRole();
  const { colors } = useTheme();
  const toast = useToast();
  const { online } = useSync();
  const act = useTeamAction();
  const sites = useSites();
  const [f, setF] = useState<SupervisorForm>(() => ({ name: '', email: '', phone: '', password: newPassword(), all: true, ids: [] }));
  const [errors, setErrors] = useState<SupervisorErrors>({});
  const [login, setLogin] = useState<Login | null>(null);
  const set = (patch: Partial<SupervisorForm>) => { setF((c) => ({ ...c, ...patch })); setErrors({}); };

  if (!can('team.manage')) return <Redirect href="/more/settings" />;

  const submit = () => {
    const e = supervisorErrors(f);
    setErrors(e);
    if (Object.keys(e).length) return;
    const name = f.name.trim(), email = f.email.trim().toLowerCase(), phone = f.phone.trim();
    act.mutate({ action: 'create', name, email, phone, password: f.password, all_sites: f.all, site_ids: f.all ? [] : f.ids }, {
      onSuccess: () => setLogin({ name, email, phone, password: f.password, sites: siteSummary(f.all ? [] : f.ids, sites.data ?? []) }),
      onError: (err) => toast.error('Couldn’t add them', (err as Error).message),
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior="padding">
      <NavBar title={login ? 'Login ready' : 'Add a supervisor'} />
      <ScrollView key={login ? 'done' : 'form'} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {login ? (
          <>
            <AppText tone="ink2">{`${login.name} can sign in now, on the phone app or the web.`}</AppText>
            <LoginCard login={login} />
            <Button title="Done" variant="ghost" onPress={() => goBack()} full />
          </>
        ) : (
          <>
            {!online ? <View style={{ marginHorizontal: -16 }}><Banner>Needs internet.</Banner></View> : null}
            <AppText variant="caption">Supervisors mark attendance, plan the crew and add materials, expenses and photos. They can’t see pay, client payments or bank details.</AppText>
            <Field label="Name" icon="user" value={f.name} onChangeText={(name) => set({ name })} autoCapitalize="words" placeholder="e.g. Ramesh Kumar" error={errors.name} />
            <Field label="Login email" icon="mail" value={f.email} onChangeText={(email) => set({ email })} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="ramesh@example.com" error={errors.email} />
            <Field label="Phone for WhatsApp (optional)" icon="phone" value={f.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" placeholder="98765 43210" />
            <PasswordBox value={f.password} onChange={(password) => set({ password })} error={errors.password} />
            <View style={{ gap: 6 }}>
              <AppText variant="label">Sites they can see</AppText>
              <SitePicker all={f.all} setAll={(all) => set({ all })} ids={f.ids} setIds={(ids) => set({ ids })} error={errors.sites} />
            </View>
            <Button title="Create login" onPress={submit} loading={act.isPending} disabled={!online} full />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
