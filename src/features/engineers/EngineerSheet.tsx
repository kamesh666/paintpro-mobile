import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { useSaveEngineer } from '@/data/repositories/phase3Repos';
import { useSync } from '@/data/SyncProvider';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { OptionRow } from '@/components/Controls';
import { Banner } from '@/components/Chrome';
import type { EngineerRow } from './logic';
import { useToast } from '@/components/Toast';

/** Add or edit an engineer / builder (contractor, online). */
export function EngineerSheet({ value, onClose }: { value: Partial<EngineerRow> | null; onClose: () => void }) {
  const toast = useToast();
  const save = useSaveEngineer();
  const { online } = useSync();
  const [v, setV] = useState<Partial<EngineerRow>>({});
  const open = !!value;
  useEffect(() => { if (value) setV(value); }, [value]);
  const set = (p: Partial<EngineerRow>) => setV((x) => ({ ...x, ...p }));
  const close = () => { setV({}); onClose(); };
  const submit = () => {
    if (!v.name || v.name.trim().length < 2) return toast.error('Enter a name');
    if (!v.phone_number || v.phone_number.replace(/\D/g, '').length < 10) return toast.error('Enter a 10-digit phone number');
    save.mutate({
      id: v.id, user_id: v.user_id, created_at: v.created_at, total_projects_referred: v.total_projects_referred,
      entity_type: v.entity_type ?? 'Engineer', name: v.name.trim(), company_name: v.company_name?.trim() || null,
      phone_number: v.phone_number.trim(), email: v.email?.trim() || null, commission_rate_percent: Number(v.commission_rate_percent) || 0, notes: v.notes ?? null,
    }, { onSuccess: close, onError: (e) => toast.error("Couldn't save", (e as Error).message) });
  };
  return (
    <Sheet visible={open} onClose={close} title={v.id ? 'Edit' : 'Add engineer or builder'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        {!online ? <Banner>Needs internet.</Banner> : null}
        <OptionRow label="Type" options={['Engineer', 'Builder'] as const} value={(v.entity_type as 'Engineer' | 'Builder') ?? 'Engineer'} onChange={(t) => set({ entity_type: t })} />
        <Field label="Name" value={v.name ?? ''} onChangeText={(t) => set({ name: t })} />
        <Field label="Company" value={v.company_name ?? ''} onChangeText={(t) => set({ company_name: t })} placeholder="Optional" />
        <Field label="Phone" value={v.phone_number ?? ''} onChangeText={(t) => set({ phone_number: t })} keyboardType="phone-pad" />
        <Field label="Email" value={v.email ?? ''} onChangeText={(t) => set({ email: t })} autoCapitalize="none" keyboardType="email-address" placeholder="Optional" />
        <Field label="Commission %" value={String(v.commission_rate_percent ?? 0)} onChangeText={(t) => set({ commission_rate_percent: Number(t) || 0 })} keyboardType="decimal-pad" />
        <Button title="Save" onPress={submit} loading={save.isPending} disabled={!online} full />
      </ScrollView>
    </Sheet>
  );
}
