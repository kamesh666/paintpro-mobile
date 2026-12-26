import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Switch, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/components/tabOrigins';
import { initials, type MemberRow } from '@/auth/workspace';
import { useRole } from '@/auth/AuthProvider';
import { useTeam, useTeamAction } from '@/data/repositories/phase3Repos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Banner, NavBar } from '@/components/Chrome';
import { Field } from '@/components/Field';
import { ScreenSkeleton } from '@/components/Skeleton';
import { Avatar, Card, Chip, EmptyState } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { hasLogin, memberState, passwordError, siteSummary, supervisorErrors, type Login } from '@/features/team/logic';
import { InfoRow, LoginCard, PasswordBox, SitePicker, newPassword } from '@/features/team/parts';

/** One supervisor: their login, details and sites. Owner only, changes need internet. */
export default function SupervisorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useRole();
  const { colors } = useTheme();
  const allowed = can('team.manage');
  const team = useTeam(allowed);
  const member = team.data?.find((m) => m.id === id);
  if (!allowed) return <Redirect href="/more/settings" />;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior="padding">
      <NavBar title="Supervisor" />
      {member ? <Details key={member.id} member={member} />
        : team.isPending ? <ScreenSkeleton />
        : team.isError ? <EmptyState title="Couldn’t load your team" body="Check your internet, then try again." action={<Button title="Try again" variant="secondary" onPress={() => { team.refetch(); }} />} />
        : <EmptyState title="Supervisor not found" />}
    </KeyboardAvoidingView>
  );
}

function Details({ member }: { member: MemberRow }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { online } = useSync();
  const sites = useSites();
  const save = useTeamAction();
  const setPass = useTeamAction();
  const remove = useTeamAction();
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone_number ?? '');
  const [all, setAll] = useState(!member.assigned_site_ids?.length);
  const [ids, setIds] = useState<string[]>(member.assigned_site_ids ?? []);
  const [active, setActive] = useState(member.is_active);
  const [tried, setTried] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [login, setLogin] = useState<Login | null>(null);

  const state = memberState(member);
  const login0 = hasLogin(member);
  const errors = tried ? supervisorErrors({ name, email: member.email, phone, password: '', all, ids }, true) : {};
  const badPassword = password !== null && password !== '' ? passwordError(password) : undefined;
  const busy = save.isPending || setPass.isPending || remove.isPending;

  const saveDetails = () => {
    setTried(true);
    if (Object.keys(supervisorErrors({ name, email: member.email, phone, password: '', all, ids }, true)).length) return;
    save.mutate({ action: 'update', member_id: member.id, name: name.trim(), phone: phone.trim(), all_sites: all, site_ids: all ? [] : ids, is_active: active }, {
      onSuccess: () => { toast.ok(`${name.trim()} updated`); goBack(); },
      onError: (e) => toast.error('Couldn’t save', (e as Error).message),
    });
  };

  const savePassword = () => {
    if (password === null || passwordError(password)) return;
    setPass.mutate({ action: 'set_password', member_id: member.id, password }, {
      onSuccess: () => {
        setLogin({ name: member.name, email: member.email, phone: member.phone_number ?? '', password, sites: siteSummary(member.assigned_site_ids, sites.data ?? []) });
        setPassword(null);
      },
      onError: (e) => toast.error('Couldn’t set the password', (e as Error).message),
    });
  };

  const confirmRemove = () => Alert.alert(`Remove ${member.name}?`, 'Their login is deleted and they can no longer sign in. This can’t be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ action: 'delete', member_id: member.id }, {
      onSuccess: () => { toast.ok(`${member.name} removed`); goBack(); },
      onError: (e) => toast.error('Couldn’t remove them', (e as Error).message),
    }) },
  ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {!online ? <View style={{ marginHorizontal: -16 }}><Banner>Needs internet to make changes.</Banner></View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar label={initials(member.name)} size={52} />
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <AppText variant="title2">{member.name}</AppText>
          <Chip label={state.label} tone={state.tone} />
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <AppText variant="section" accessibilityRole="header">Login</AppText>
        {login ? <LoginCard login={login} /> : (
          <Card padded style={{ gap: 12, marginHorizontal: 0 }}>
            <InfoRow label="Login email" value={member.email} strong />
            {password === null ? (
              <>
                <InfoRow label="Password" value={login0 ? '••••••••' : 'Not set yet'} strong />
                <AppText variant="caption">{login0 ? 'A saved password can’t be read back. Set a new one to see it and share it. The old one stops working.' : 'They were added before logins were made automatically. Create one so they can sign in.'}</AppText>
                <Button title={login0 ? 'Set a new password' : 'Create login'} icon="lock" variant="secondary" onPress={() => setPassword(newPassword())} disabled={!online || busy} full />
              </>
            ) : (
              <>
                <PasswordBox value={password} onChange={setPassword} error={badPassword} />
                <Button title={login0 ? 'Save password' : 'Create login'} onPress={savePassword} loading={setPass.isPending} disabled={!online || busy || !!passwordError(password)} full />
                <Button title="Cancel" variant="ghost" onPress={() => setPassword(null)} disabled={busy} full />
              </>
            )}
          </Card>
        )}
      </View>

      <View style={{ gap: 12 }}>
        <AppText variant="section" accessibilityRole="header">Details</AppText>
        <Field label="Name" icon="user" value={name} onChangeText={setName} autoCapitalize="words" error={errors.name} />
        <Field label="Phone for WhatsApp" icon="phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <View style={{ gap: 6 }}>
          <AppText variant="label">Sites they can see</AppText>
          <SitePicker all={all} setAll={setAll} ids={ids} setIds={setIds} error={errors.sites} />
        </View>
        {login0 ? (
          <Card padded style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 0 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyMedium">Can sign in</AppText>
              <AppText variant="caption">Switch off to block their login without removing them</AppText>
            </View>
            <Switch value={active} onValueChange={setActive} accessibilityLabel="Can sign in" trackColor={{ true: colors.acc, false: colors.line2 }} />
          </Card>
        ) : null}
        <Button title="Save details" onPress={saveDetails} loading={save.isPending} disabled={!online || busy} full />
        <Button title="Remove supervisor" variant="ghost" onPress={confirmRemove} loading={remove.isPending} disabled={!online || busy} full />
      </View>
    </ScrollView>
  );
}
