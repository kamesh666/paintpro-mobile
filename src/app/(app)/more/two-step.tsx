import { useState } from 'react';
import { Alert, Linking, ScrollView, Share, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useWorkspace } from '@/auth/AuthProvider';
import { supabase } from '@/data/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Banner, NavBar } from '@/components/Chrome';
import { Icon } from '@/components/Icon';
import { Card, Chip } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { CodeField, codeReady } from '@/features/auth/CodeField';
import { groupKey, qrSvg, useRefreshFactors, useTotpFactor } from '@/features/auth/mfa';

type Setup = { factorId: string; secret: string; uri: string; qr: string | null };

/** Settings → Two-step verification: an authenticator app's code after the password, so a stolen password isn't enough. */
export default function TwoStepScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const ws = useWorkspace();
  const factors = useTotpFactor();
  const refresh = useRefreshFactors();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = !!factors.data?.verified;

  const start = async () => {
    setError(null); setBusy(true);
    try {
      // A setup started earlier and not finished blocks a new one: clear it first.
      for (const f of factors.data?.unverified ?? []) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `PaintPro ${Date.now()}`, issuer: 'PaintPro' });
      if (e) throw e;
      setSetup({ factorId: data.id, secret: data.totp.secret, uri: data.totp.uri, qr: qrSvg(data.totp.qr_code) });
      setCode('');
    } catch (e) {
      toast.error('Couldn’t start setup', (e as Error).message);
    } finally { setBusy(false); }
  };

  const finish = async (c = code) => {
    if (!setup || !codeReady(c) || busy) return;
    setError(null); setBusy(true);
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.factorId, code: c });
    setBusy(false);
    if (e) { setError('That code didn’t match. Check the phone’s time is automatic, then use the newest code.'); setCode(''); return; }
    setSetup(null);
    refresh();
    toast.ok('Two-step verification is on', { body: 'Next time you sign in, PaintPro will ask for a code from your authenticator app.' });
  };

  const turnOff = () => Alert.alert('Turn off two-step verification?', 'Then your password alone will open your account.', [
    { text: 'Keep it on', style: 'cancel' },
    { text: 'Turn off', style: 'destructive', onPress: async () => {
      const id = factors.data?.verified?.id;
      if (!id) return;
      const { error: e } = await supabase.auth.mfa.unenroll({ factorId: id });
      if (e) return toast.error('Couldn’t turn it off', e.message);
      await supabase.auth.refreshSession().catch(() => {});
      refresh();
      toast.info('Two-step verification is off');
    } },
  ]);

  const openApp = () => Linking.openURL(setup!.uri).catch(() =>
    toast.info('No authenticator app opened', 'Install Google Authenticator or Microsoft Authenticator, then add the setup key by hand.'));

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar title="Two-step verification" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {factors.isPending ? <ListSkeleton rows={2} /> : setup ? (
          <>
            <AppText variant="title3">1. Add PaintPro to your authenticator app</AppText>
            <Button title="Open authenticator app" icon="shield" onPress={openApp} full />
            <AppText variant="caption">Uses Google Authenticator, Microsoft Authenticator or any app that shows 6-digit codes. Authenticator on another phone? Scan this:</AppText>
            {setup.qr ? (
              <View style={{ alignSelf: 'center', padding: 12, backgroundColor: '#FFFFFF', borderRadius: radius.card }}>
                <SvgXml xml={setup.qr} width={180} height={180} />
              </View>
            ) : null}
            <Card padded>
              <View style={{ gap: 6 }}>
                <AppText variant="label">Or type this setup key</AppText>
                <AppText selectable numeric style={{ fontFamily: font.semibold, fontSize: 17, letterSpacing: 1 }}>{groupKey(setup.secret)}</AppText>
                <AppText variant="caption">Account: {ws.email} · Time-based</AppText>
                <Button title="Share the key to save it" icon="share" variant="secondary" compact
                  onPress={() => Share.share({ message: `PaintPro two-step setup key for ${ws.email}: ${setup.secret}` }).catch(() => {})} />
              </View>
            </Card>
            <Banner>Save this key somewhere safe (a note only you can read). If you lose your phone, adding it to a new authenticator gets you back in.</Banner>
            <AppText variant="title3">2. Enter the 6-digit code it shows</AppText>
            <CodeField label="Code from the app" value={code} error={error} onSubmit={() => finish()}
              onChange={(v) => { setCode(v); if (v.length === 6) finish(v); }} />
            <Button title="Turn on" icon="check" onPress={() => finish()} loading={busy} disabled={!codeReady(code)} full />
            <Button title="Cancel" variant="ghost" onPress={() => { supabase.auth.mfa.unenroll({ factorId: setup.factorId }).catch(() => {}); setSetup(null); refresh(); }} full />
          </>
        ) : (
          <>
            <Card padded>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: on ? colors.chipOkBg : colors.wash2, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="shield" size={22} color={on ? colors.ok : colors.ink2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ fontFamily: font.semibold, fontSize: 16 }}>{on ? 'On' : 'Off'}</AppText>
                  <AppText variant="caption">{on ? 'Signing in needs your password and a code from your authenticator app.' : 'Your password alone opens your account.'}</AppText>
                </View>
                <Chip label={on ? 'Protected' : 'Off'} tone={on ? 'ok' : 'mute'} />
              </View>
            </Card>
            <AppText tone="ink2">
              Your account holds pay, bank details and client money. With two-step verification, someone who learns your password still can’t get in without your phone.
            </AppText>
            {on ? <Button title="Turn off" variant="destructive" onPress={turnOff} full />
              : <Button title="Set up two-step verification" icon="shield" onPress={start} loading={busy} full />}
            {factors.isError ? <AppText variant="caption" tone="bad">Couldn’t check: {(factors.error as Error).message}</AppText> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
