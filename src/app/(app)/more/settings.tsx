import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import Constants from 'expo-constants';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { useAuth, useWorkspace } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useSync } from '@/data/SyncProvider';
import { useBusiness } from '@/features/business/useBusiness';
import { missingDetails } from '@/features/business/business';
import { supabase } from '@/data/supabase';
import { qk } from '@/data/queryClient';
import type { OutboxItem } from '@/data/outbox/types';
import { useTheme, type ThemePreference } from '@/theme/ThemeProvider';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Avatar, Card, Chip, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { useTotpFactor } from '@/features/auth/mfa';
import { NavBar, Screen, Segmented } from '@/components/Chrome';
import { InviteSheet, MemberSheet } from '@/features/team/TeamSheets';
import type { MemberRow } from '@/auth/workspace';

const entityLabel: Record<string, string> = {
  attendance: 'Attendance', advances: 'Advance', crew_assignments: 'Crew plan', site_expenses: 'Expense',
  materials: 'Material', site_photos: 'Photo', equipment_check_events: 'Equipment check', site_stages: 'Stage',
};

export default function SettingsScreen() {
  const ws = useWorkspace();
  const mfa = useTotpFactor();
  const { signOut, can } = useAuth();
  const sync = useSync();
  const { colors, preference, setPreference } = useTheme();
  const [failedItems, setFailedItems] = useState<OutboxItem[]>([]);
  const [inviting, setInviting] = useState(false);
  const [member, setMember] = useState<MemberRow | null>(null);

  const loadFailed = useCallback(async () => setFailedItems(await sync.listFailed()), [sync]);
  useEffect(() => { loadFailed(); }, [loadFailed, sync.failed]);

  const biz = useBusiness();
  const missing = missingDetails(biz);
  const team = useQuery({
    queryKey: qk.team(ws.orgId),
    enabled: can('team.manage'),
    queryFn: async () => {
      const { data, error } = await supabase.from('organization_members').select('*').eq('org_id', ws.orgId).order('created_at');
      if (error) throw error;
      return data;
    },
  });

  const confirmSignOut = () => {
    const waiting = sync.pending + sync.failed;
    Alert.alert(
      'Sign out?',
      waiting > 0
        ? `${waiting} ${waiting === 1 ? 'entry hasn’t' : 'entries haven’t'} uploaded yet. Signing out deletes ${waiting === 1 ? 'it' : 'them'} from this phone.`
        : 'You can sign in again any time.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: signOut }],
    );
  };

  const syncLine = sync.lastSyncedAt
    ? `Last synced ${formatDistanceToNow(sync.lastSyncedAt, { addSuffix: true })}`
    : sync.online ? 'Not synced yet' : 'Offline';

  return (
    <Screen>
      <NavBar transparent />
      <AppText variant="largeTitle" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>Settings</AppText>

      <Card>
        <ListRow
          left={<Avatar label={initials(biz.name || ws.displayName)} accent size={48} />}
          title={biz.name || ws.displayName}
          subtitle={`${ws.role} · ${ws.email}`}
        />
      </Card>

      {can('business.settings') ? (
        <View style={{ gap: 8 }}>
          <SectionTitle title="Business" />
          <ListGroup>
            <ListRow title="Business details" chevron onPress={() => router.push('/more/business')}
              subtitle={missing.length ? `Add ${missing.join(', ')} for your quotations` : [biz.phone, biz.gstin && `GSTIN ${biz.gstin}`].filter(Boolean).join(' · ')}
              right={missing.length ? <Chip label={`${missing.length} missing`} tone="warn" /> : <Chip label="Complete" tone="ok" />} />
          </ListGroup>
          <AppText variant="caption" style={{ paddingHorizontal: 20 }}>Name, mobile, email, GSTIN and bank details printed on every PDF.</AppText>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <SectionTitle title="Security" />
        <ListGroup>
          <ListRow title="Two-step verification" chevron onPress={() => router.push('/more/two-step')}
            subtitle={mfa.data?.verified ? 'A code from your authenticator app after your password' : 'Recommended: protects pay and bank details'}
            right={<Chip label={mfa.data?.verified ? 'On' : 'Off'} tone={mfa.data?.verified ? 'ok' : ws.role === 'Contractor' ? 'warn' : 'mute'} />} />
        </ListGroup>
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle title="Sync" />
        <ListGroup>
          <ListRow
            left={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sync.pending ? colors.warn : colors.ok }} />}
            title={sync.pending ? `${sync.pending} ${sync.pending === 1 ? 'entry' : 'entries'} waiting` : 'Everything uploaded'}
            subtitle={`${syncLine}${sync.pending && !sync.online ? ' · will retry when online' : ''}`}
            right={<Button title="Sync now" variant="secondary" compact loading={sync.syncing} disabled={!sync.online} onPress={sync.syncNow} />}
          />
          {failedItems.map((item) => (
            <ListRow
              key={item.id}
              left={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.bad }} />}
              title={`${entityLabel[item.entity] ?? item.entity} couldn't upload`}
              subtitle={item.last_error ?? undefined}
              right={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button title="Retry" variant="secondary" compact onPress={async () => { await sync.retry(item.id); loadFailed(); }} />
                  <Button title="Discard" variant="ghost" compact onPress={() =>
                    Alert.alert('Discard this entry?', 'It will not be uploaded. This can’t be undone.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Discard', style: 'destructive', onPress: async () => { await sync.discard(item.id); loadFailed(); } },
                    ])} />
                </View>
              }
            />
          ))}
        </ListGroup>
      </View>

      {can('team.manage') ? (
        <View style={{ gap: 8 }}>
          <SectionTitle title="Team" />
          <ListGroup>
            {(team.data ?? []).map((m) => (
              <ListRow key={m.id} left={<Avatar label={initials(m.name)} />} title={m.name} onPress={() => setMember(m)}
                subtitle={`${m.role} · ${m.assigned_site_ids?.length ? `${m.assigned_site_ids.length} sites` : 'All sites'}`}
                right={<Chip label={m.is_active ? 'Active' : 'Off'} tone={m.is_active ? 'ok' : 'mute'} />} />
            ))}
            <ListRow title={team.isPending ? 'Loading team…' : 'Invite a supervisor'} titleTone="acc" onPress={() => setInviting(true)}
              left={<Avatar label="+" />} />
          </ListGroup>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <SectionTitle title="App" />
        <ListGroup>
          <ListRow title="Theme" right={
            <Segmented<ThemePreference> label="Theme" value={preference} onChange={setPreference}
              options={[{ value: 'light', label: 'Light' }, { value: 'system', label: 'Auto' }, { value: 'dark', label: 'Dark' }]} />
          } />
          <ListRow title="Version" right={<AppText variant="caption">{Constants.expoConfig?.version ?? '—'}</AppText>} />
        </ListGroup>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <Button title="Sign out" variant="secondary" onPress={confirmSignOut} full />
      </View>
      <InviteSheet visible={inviting} onClose={() => setInviting(false)} />
      <MemberSheet member={member} onClose={() => setMember(null)} />
    </Screen>
  );
}
