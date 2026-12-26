import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/components/tabOrigins';
import { format } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useLabours } from '@/data/repositories/fieldRepos';
import { useSaveLabour } from '@/data/repositories/peopleRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { labourRoles, labourSchema } from '@shared/schemas';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { OptionRow } from '@/components/Controls';
import { Banner, NavBar } from '@/components/Chrome';
import { useToast } from '@/components/Toast';

type Role = (typeof labourRoles)[number];
type Errors = Partial<Record<'name' | 'phone_number' | 'daily_wage' | 'joined_date', string>>;

/** Add or edit a painter (contractor only, needs internet). */
export default function PainterFormScreen() {
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { can } = useRole();
  const { colors } = useTheme();
  const { online } = useSync();
  const labours = useLabours();
  const save = useSaveLabour();
  const existing = id ? labours.data?.find((l) => l.id === id) : undefined;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('Painter');
  const [wage, setWage] = useState('');
  const [joined, setJoined] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setPhone(existing.phone_number);
    setRole((labourRoles as readonly string[]).includes(existing.role) ? (existing.role as Role) : 'Painter');
    setWage(String(existing.daily_wage));
    setJoined(existing.joined_date);
    setNotes(existing.notes ?? '');
    setActive(existing.is_active);
  }, [existing?.id]); // load once per painter

  if (!can('painters.manage')) return <Redirect href="/more/painters" />;

  const submit = () => {
    const candidate = {
      id: existing?.id ?? 'pending', org_id: 'pending', user_id: existing?.user_id ?? 'pending',
      name, phone_number: phone.replace(/[\s-]/g, ''), role, daily_wage: Number(wage), joined_date: joined,
      notes: notes.trim() || null, is_active: active,
    };
    const parsed = labourSchema.safeParse(candidate);
    if (!parsed.success) {
      const e: Errors = {};
      for (const i of parsed.error.issues) e[i.path[0] as keyof Errors] ??= i.message;
      return setErrors(e);
    }
    setErrors({});
    const wageChanged = existing && Number(wage) !== existing.daily_wage;
    save.mutate({ ...candidate, id: existing?.id, user_id: existing?.user_id }, {
      onSuccess: () => {
        if (wageChanged) toast.info('Wage updated', 'Applies to attendance from now on. Days already marked keep their old wage.');
        goBack();
      },
      onError: (err) => toast.error("Couldn't save", (err as Error).message),
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar title={existing ? 'Edit painter' : 'New painter'} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {!online ? <Banner>Needs internet. Painter details and wages save straight to the server.</Banner> : null}
        <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" error={errors.name} />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errors.phone_number} />
        <OptionRow label="Role" options={labourRoles} value={role} onChange={setRole} />
        <Field label="Wage for one shift (₹)" value={wage} onChangeText={setWage} keyboardType="number-pad" error={errors.daily_wage}
          hint={existing ? 'Changing this affects new attendance only.' : undefined} />
        <Field label="Joined on (YYYY-MM-DD)" value={joined} onChangeText={setJoined} error={errors.joined_date} />
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 72, paddingTop: 10, textAlignVertical: 'top' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
          <AppText variant="bodyMedium">Active</AppText>
          <Switch value={active} onValueChange={setActive} accessibilityLabel="Active" trackColor={{ true: colors.acc, false: colors.line2 }} />
        </View>
        <Button title={existing ? 'Save changes' : 'Add painter'} onPress={submit} loading={save.isPending} disabled={!online} full />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
