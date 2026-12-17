import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useDispatchEquipment, useEquipment, useEquipmentCheck, useReceiveEquipment } from '@/data/repositories/phase3Repos';
import { useLabours } from '@/data/repositories/fieldRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { equipmentConditions } from '@shared/schemas';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { OptionRow } from '@/components/Controls';
import { NavBar, Screen } from '@/components/Chrome';
import { Card, Chip, EmptyState, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { activePainters } from '@/features/attendance/register';
import { equipmentChip, equipmentHistory, openTransferFor, whereLine } from '@/features/equipment/logic';
import { ScreenSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const SHORT_CONDITIONS = ['Good', 'Fair', 'Needs Repair', 'Damaged / Missing Parts'] as const;
const label = (c: string) => ({ 'Needs Repair': 'Worn', 'Damaged / Missing Parts': 'Damaged' } as Record<string, string>)[c] ?? c;
const CHECKS = ['Shift Check-Out (Work Start)', 'Shift Check-In (End of Day)', 'Daily Condition Audit'] as const;
const checkLabel = (c: string) => ({ 'Shift Check-Out (Work Start)': 'Out', 'Shift Check-In (End of Day)': 'In', 'Daily Condition Audit': 'Check' } as Record<string, string>)[c] ?? c;

/** Equipment item — the "Equipment transfer" artboard: where it is, dispatch / receive, daily checks. */
export default function EquipmentDetail() {
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { can } = useRole();
  const q = useEquipment();
  const sites = useSites();
  const labours = useLabours();
  const dispatch = useDispatchEquipment();
  const receive = useReceiveEquipment();
  const check = useEquipmentCheck();
  const [sheet, setSheet] = useState<'send' | 'check' | null>(null);
  const [cond, setCond] = useState<(typeof SHORT_CONDITIONS)[number]>('Good');
  const [note, setNote] = useState('');

  const item = q.data?.items.find((e) => e.id === id);
  const open = item && q.data ? openTransferFor(q.data.transfers, item.id) : null;
  const history = useMemo(() => (item && q.data ? equipmentHistory(item.id, q.data.transfers, q.data.checks) : []), [item, q.data]);

  if (!item) return <Screen><NavBar transparent />{q.isPending ? <ScreenSkeleton /> : <EmptyState title="Not found" />}</Screen>;
  const chip = equipmentChip(item);
  const done = (r: { offline: boolean }, what: string) => toast.ok(what, { body: r.offline ? 'Saved on this phone; uploads when you’re online.' : undefined });

  const confirmReceive = () => open && receive.mutate({ item, transfer: open, condition: cond, notes: note }, {
    onSuccess: (r) => { setNote(''); done(r, 'Received'); }, onError: (e) => toast.error("Couldn't save", (e as Error).message) });

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar title={item.name} />
      <ScrollView contentContainerStyle={{ gap: 16, paddingVertical: 12, paddingBottom: 32 }}>
        <View style={{ paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <AppText variant="caption" style={{ flex: 1 }}>
            {item.equipment_code}{item.purchase_date ? ` · bought ${format(parseISO(item.purchase_date), 'MMM yyyy')}` : ''} · {formatINR(Number(item.purchase_cost))}
          </AppText>
          <Chip label={chip.label} tone={chip.tone} />
        </View>
        <Card padded>
          <AppText variant="caption">Now</AppText>
          <AppText variant="title3">{whereLine(item, open)}</AppText>
          <AppText variant="caption">Condition {item.condition_status}{item.last_inspected_date ? ` · checked ${format(parseISO(item.last_inspected_date), 'd MMM')}` : ''}{item.service_due_date ? ` · service due ${format(parseISO(item.service_due_date), 'd MMM')}` : ''}</AppText>
        </Card>

        {open ? (
          <Card padded>
            <View style={{ gap: 12 }}>
              <AppText variant="title2" accessibilityRole="header">Receive it</AppText>
              <AppText variant="caption">Sent {format(parseISO(`${open.transfer_date}T${open.transfer_time ?? '00:00'}`), 'd MMM, HH:mm')} from {open.from_site_name ?? 'depot'} by {open.dispatched_by_name ?? '—'} · condition {open.condition_on_dispatch}{open.transported_by_name ? ` · carried by ${open.transported_by_name}` : ''}</AppText>
              <OptionRow label="Condition" options={SHORT_CONDITIONS.map(label)} value={label(cond)}
                onChange={(l) => setCond(SHORT_CONDITIONS.find((c) => label(c) === l) ?? 'Good')} />
              <Field label="Note" value={note} onChangeText={setNote} placeholder="e.g. One rubber foot missing" />
              <Button title={`Confirm received at ${open.to_site_name ?? 'depot'}`} onPress={confirmReceive} loading={receive.isPending} disabled={!can('field.add')} />
            </View>
          </Card>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
            <Button title="Send somewhere" style={{ flex: 1 }} disabled={!can('field.add') || item.status === 'Decommissioned'} onPress={() => { setCond('Good'); setSheet('send'); }} />
            <Button title="Daily check" variant="secondary" style={{ flex: 1 }} disabled={!can('field.add')} onPress={() => { setCond('Good'); setSheet('check'); }} />
          </View>
        )}

        <View style={{ gap: 8 }}>
          <SectionTitle title="History" />
          {history.length === 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>No moves or checks yet.</AppText> : (
            <ListGroup>
              {history.slice(0, 20).map((h, i) => (
                <ListRow key={i} title={h.title} subtitle={`${format(parseISO(h.at.length > 10 ? h.at : `${h.at}T00:00`), 'd MMM, HH:mm')} · ${h.detail}`} />
              ))}
            </ListGroup>
          )}
        </View>
      </ScrollView>

      <SendSheet visible={sheet === 'send'} onClose={() => setSheet(null)} item={item} sites={(sites.data ?? []).filter((s) => s.status === 'Ongoing')}
        painters={activePainters(labours.data ?? [])} pending={dispatch.isPending}
        onSend={(v) => dispatch.mutate({ item, ...v }, {
          onSuccess: (r) => { setSheet(null); done(r, 'On its way'); }, onError: (e) => toast.error("Couldn't save", (e as Error).message) })} />
      <CheckSheet visible={sheet === 'check'} onClose={() => setSheet(null)} pending={check.isPending}
        onSave={(v) => check.mutate({ item, ...v }, {
          onSuccess: (r) => { setSheet(null); done(r, 'Check saved'); }, onError: (e) => toast.error("Couldn't save", (e as Error).message) })} />
    </View>
  );
}

function SendSheet({ visible, onClose, item, sites, painters, pending, onSend }: {
  visible: boolean; onClose: () => void; item: { current_site_id: string | null; condition_status: string }; pending: boolean;
  sites: { id: string; site_name: string }[]; painters: { id: string; name: string; role: string }[];
  onSend: (v: { to: { type: 'Site' | 'Warehouse' | 'Maintenance / Service Center'; siteId?: string; siteName?: string }; condition: string; recipient: { id: string; name: string } | null; carrier: { id: string; name: string } | null; vehicle?: string; notes?: string }) => void;
}) {
  const { colors } = useTheme();
  const [to, setTo] = useState<string>('depot');
  const [cond, setCond] = useState<string>(equipmentConditions.includes(item.condition_status as never) ? item.condition_status : 'Good');
  const [recipient, setRecipient] = useState<string | null>(null);
  const [carrier, setCarrier] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState('');
  const [notes, setNotes] = useState('');
  const dest = [{ id: 'depot', name: 'Depot' }, ...sites.filter((s) => s.id !== item.current_site_id).map((s) => ({ id: s.id, name: s.site_name })), { id: 'service', name: 'Service / repair' }];
  const pick = (list: { id: string; name: string }[], value: string | null, set: (v: string | null) => void, title: string) => (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{title}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {list.map((o) => {
          const on = o.id === value;
          return (
            <Pressable key={o.id} onPress={() => set(on && title !== 'To' ? null : o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[styles.opt, { borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.acc : colors.surface }]}>
              <AppText style={{ fontSize: 14, color: on ? colors.onAcc : colors.ink }}>{o.name}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
  const submit = () => {
    const site = sites.find((s) => s.id === to);
    const p = (pid: string | null) => { const x = painters.find((l) => l.id === pid); return x ? { id: x.id, name: x.name } : null; };
    onSend({
      to: to === 'depot' ? { type: 'Warehouse' } : to === 'service' ? { type: 'Maintenance / Service Center' } : { type: 'Site', siteId: site?.id, siteName: site?.site_name },
      condition: cond, recipient: p(recipient), carrier: p(carrier), vehicle, notes,
    });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Send somewhere">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        {pick(dest, to, (v) => setTo(v ?? 'depot'), 'To')}
        <OptionRow label="Condition now" options={equipmentConditions} value={cond as (typeof equipmentConditions)[number]} onChange={setCond} />
        {pick(painters.map((l) => ({ id: l.id, name: l.name })).slice(0, 12), carrier, setCarrier, 'Carried by (optional)')}
        {to !== 'depot' && to !== 'service' ? pick(painters.map((l) => ({ id: l.id, name: l.name })).slice(0, 12), recipient, setRecipient, 'For (optional)') : null}
        <Field label="Vehicle" value={vehicle} onChangeText={setVehicle} placeholder="e.g. goods auto, bike" />
        <Field label="Note" value={notes} onChangeText={setNotes} placeholder="Optional" />
        <Button title="Send" onPress={submit} loading={pending} full />
      </ScrollView>
    </Sheet>
  );
}

function CheckSheet({ visible, onClose, pending, onSave }: {
  visible: boolean; onClose: () => void; pending: boolean;
  onSave: (v: { eventType: string; condition: string; cleaned: boolean; issues?: string; hours?: number | null }) => void;
}) {
  const { colors } = useTheme();
  const [type, setType] = useState<string>(CHECKS[1]);
  const [cond, setCond] = useState<(typeof SHORT_CONDITIONS)[number]>('Good');
  const [cleaned, setCleaned] = useState(true);
  const [issues, setIssues] = useState('');
  const [hours, setHours] = useState('');
  return (
    <Sheet visible={visible} onClose={onClose} title="Daily check">
      <OptionRow label="Type" options={CHECKS.map(checkLabel)} value={checkLabel(type)} onChange={(l) => setType(CHECKS.find((c) => checkLabel(c) === l) ?? CHECKS[1])} />
      <OptionRow label="Condition" options={SHORT_CONDITIONS.map(label)} value={label(cond)} onChange={(l) => setCond(SHORT_CONDITIONS.find((c) => label(c) === l) ?? 'Good')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <AppText variant="bodyMedium">Cleaned and locked away</AppText>
        <Switch value={cleaned} onValueChange={setCleaned} accessibilityLabel="Cleaned and locked away" trackColor={{ true: colors.acc, false: colors.line2 }} />
      </View>
      <Field label="Problems" value={issues} onChangeText={setIssues} placeholder="Optional" />
      <Field label="Hours used" value={hours} onChangeText={setHours} keyboardType="decimal-pad" placeholder="Optional" />
      <Button title="Save check" loading={pending} full onPress={() => onSave({ eventType: type, condition: cond, cleaned, issues, hours: hours ? Number(hours) : null })} />
    </Sheet>
  );
}

const styles = StyleSheet.create({ opt: { minHeight: 40, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, justifyContent: 'center' } });
