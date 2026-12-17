import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { useTeamAction } from '@/data/repositories/phase3Repos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { Banner } from '@/components/Chrome';
import type { MemberRow } from '@/auth/workspace';
import { useToast } from '@/components/Toast';

function SitePicker({ all, setAll, ids, setIds }: { all: boolean; setAll: (v: boolean) => void; ids: string[]; setIds: (v: string[]) => void }) {
  const { colors } = useTheme();
  const sites = useSites();
  const list = (sites.data ?? []).filter((s) => s.status !== 'Completed');
  return (
    <View style={{ gap: 8 }}>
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
    </View>
  );
}

/** Invite a supervisor: creates their login (manage-supervisor, action "create"). */
export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const act = useTeamAction();
  const { online } = useSync();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [all, setAll] = useState(true);
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => { if (visible) { setName(''); setEmail(''); setPhone(''); setPassword(''); setAll(true); setIds([]); } }, [visible]);

  const submit = () => {
    if (password.length < 8) return toast.error('Password too short', 'Use at least 8 characters. Give it to the supervisor yourself.');
    act.mutate({ action: 'create', name, email, phone, password, all_sites: all, site_ids: ids }, {
      onSuccess: () => { onClose(); Alert.alert('Supervisor added', `${name} can sign in with ${email.trim().toLowerCase()} and the password you set.`); },
      onError: (e) => toast.error("Couldn't add", (e as Error).message),
    });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Invite a supervisor">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        {!online ? <Banner>Needs internet.</Banner> : null}
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Email (their login)" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Mobile" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Field label="Password for them" value={password} onChangeText={setPassword} secureTextEntry hint="8+ characters. Share it with them in person or on WhatsApp." />
        <SitePicker all={all} setAll={setAll} ids={ids} setIds={setIds} />
        <AppText variant="caption">Supervisors mark attendance, plan the crew and add materials, expenses and photos. They can't see pay, client payments or bank details.</AppText>
        <Button title="Add supervisor" onPress={submit} loading={act.isPending} disabled={!online || !name.trim() || !email.trim()} full />
      </ScrollView>
    </Sheet>
  );
}

/** Change a supervisor's sites, or switch them off (manage-supervisor, action "update"). */
export function MemberSheet({ member, onClose }: { member: MemberRow | null; onClose: () => void }) {
  const toast = useToast();
  const act = useTeamAction();
  const { online } = useSync();
  const [all, setAll] = useState(true);
  const [ids, setIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const { colors } = useTheme();
  useEffect(() => {
    if (!member) return;
    const assigned = member.assigned_site_ids ?? [];
    setAll(assigned.length === 0); setIds(assigned); setActive(member.is_active);
  }, [member]);
  if (!member) return <Sheet visible={false} onClose={onClose}><View /></Sheet>;
  const save = () => act.mutate({ action: 'update', member_id: member.id, all_sites: all, site_ids: ids, is_active: active }, {
    onSuccess: onClose, onError: (e) => toast.error("Couldn't update", (e as Error).message),
  });
  return (
    <Sheet visible onClose={onClose} title={member.name}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <AppText variant="caption">{member.role} · {member.email}</AppText>
        {!online ? <Banner>Needs internet.</Banner> : null}
        <SitePicker all={all} setAll={setAll} ids={ids} setIds={setIds} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyMedium">Can sign in</AppText>
            <AppText variant="caption">Switch off to block their login</AppText>
          </View>
          <Switch value={active} onValueChange={setActive} accessibilityLabel="Can sign in" trackColor={{ true: colors.acc, false: colors.line2 }} />
        </View>
        <Button title="Save" onPress={save} loading={act.isPending} disabled={!online} full />
      </ScrollView>
    </Sheet>
  );
}
