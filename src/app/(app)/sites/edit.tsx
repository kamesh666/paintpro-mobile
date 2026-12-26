import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/components/tabOrigins';
import { useRole } from '@/auth/AuthProvider';
import { useServerFeatures, useUpdateSite, type SiteEdit } from '@/data/repositories/siteRepos';
import { SiteLocationField, type SiteLocation } from '@/features/sites/SiteLocationField';
import { siteLatLng } from '@/features/sites/location';
import { useSites } from '@/data/repositories/sitesRepo';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Field } from '@/components/Field';
import { Banner, ModalBar } from '@/components/Chrome';
import { FilterChips } from '@/components/Controls';
import { EmptyState } from '@/components/Surfaces';
import type { SiteRow } from '@/features/sites/logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

const money = (s: string) => Number(s.replace(/[,₹\s]/g, ''));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Edit project — name, client, address, type, status, budget, dates and notes. */
export default function EditSiteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useRole();
  const sites = useSites();
  const site = sites.data?.find((s) => s.id === id);
  if (!can('sites.manage')) return <Redirect href="/sites" />;
  if (!site) return <View style={{ flex: 1 }}><ModalBar title="Edit project" onCancel={() => goBack()} />{sites.isPending ? <View style={{ paddingTop: 12 }}><ListSkeleton rows={6} /></View> : <EmptyState title="Project not found" />}</View>;
  return <EditForm site={site} />;
}

function EditForm({ site }: { site: SiteRow }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { online } = useSync();
  const update = useUpdateSite();
  const features = useServerFeatures();
  const canLocate = features.data?.siteLocation === true;
  const [location, setLocation] = useState<SiteLocation | null>(() => {
    const p = siteLatLng(site);
    return p ? { ...p, accuracy: site.location_accuracy_m ?? null } : null;
  });
  const [name, setName] = useState(site.site_name);
  const [client, setClient] = useState(site.client_name);
  const [address, setAddress] = useState(site.address ?? '');
  const [type, setType] = useState<SiteEdit['site_type']>(site.site_type === 'Labour-Based' ? 'Labour-Based' : 'Contract');
  const [status, setStatus] = useState<SiteEdit['status']>(site.status === 'On Hold' || site.status === 'Completed' ? site.status : 'Ongoing');
  const [budget, setBudget] = useState(String(site.total_budget ?? 0));
  const [rate, setRate] = useState(site.client_rate_per_shift != null ? String(site.client_rate_per_shift) : '');
  const [start, setStart] = useState(site.start_date?.slice(0, 10) ?? '');
  const [end, setEnd] = useState(site.end_date?.slice(0, 10) ?? '');
  const [notes, setNotes] = useState(site.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    setError(null);
    const b = money(budget || '0');
    const r = rate.trim() ? money(rate) : null;
    if (name.trim().length < 2) return setError('Enter the project name.');
    if (client.trim().length < 2) return setError('Enter the client name.');
    if (!Number.isFinite(b) || b < 0) return setError('Budget must be a number.');
    if (type === 'Labour-Based' && (!r || r <= 0)) return setError('Enter what you bill the client per shift.');
    if (r != null && !Number.isFinite(r)) return setError('Rate per shift must be a number.');
    if (!DATE.test(start)) return setError('Start date must be YYYY-MM-DD.');
    if (end.trim() && !DATE.test(end.trim())) return setError('End date must be YYYY-MM-DD, or leave it empty.');
    if (end.trim() && end.trim() < start) return setError('End date is before the start date.');
    update.mutate({
      id: site.id, site_name: name.trim(), client_name: client.trim(), address: address.trim() || null, site_type: type, status,
      total_budget: b, client_rate_per_shift: type === 'Labour-Based' ? r : null, start_date: start,
      end_date: end.trim() || null, notes: notes.trim() || null,
      location: canLocate ? location : undefined,
    }, {
      onSuccess: () => goBack(),
      onError: (e) => toast.error("Couldn't save the project", (e as Error).message),
    });
  };

  const typeCard = (t: SiteEdit['site_type'], title: string, sub: string) => {
    const on = type === t;
    return (
      <Pressable onPress={() => setType(t)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${sub}`}
        style={{ flex: 1, borderWidth: on ? 2 : 1, borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.chipAccBg : colors.surface,
          borderRadius: radius.control, padding: on ? 10 : 11, gap: 2 }}>
        <AppText variant="title3" tone={on ? 'acc' : 'ink'}>{title}</AppText>
        <AppText variant="caption">{sub}</AppText>
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ModalBar title="Edit project" onCancel={() => goBack()} action={update.isPending ? 'Saving…' : 'Save'} onAction={save}
        actionDisabled={!online || update.isPending} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {!online ? <Banner>Needs internet to save project changes.</Banner> : null}
        <View style={{ gap: 6 }}>
          <AppText variant="label">Status</AppText>
          <View style={{ marginHorizontal: -16 }}>
            <FilterChips label="Status" value={status} onChange={setStatus}
              options={[{ value: 'Ongoing', label: 'Ongoing' }, { value: 'On Hold', label: 'Paused' }, { value: 'Completed', label: 'Completed' }]} />
          </View>
        </View>
        <Field label="Project name" value={name} onChangeText={setName} />
        <Field label="Client" value={client} onChangeText={setClient} />
        <Field label="Address" value={address} onChangeText={setAddress} />
        <SiteLocationField value={location} onChange={setLocation} disabledReason={features.data?.siteLocation === false ? "Needs a one-time database update before locations can be saved." : null} />
        <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Project type">
          <AppText variant="label">Project type</AppText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {typeCard('Contract', 'Contract', 'Fixed price, you buy material')}
            {typeCard('Labour-Based', 'Labour-based', 'Billed per shift')}
          </View>
        </View>
        <Field label="Total budget (₹)" value={budget} onChangeText={setBudget} keyboardType="number-pad" />
        {type === 'Labour-Based' ? <Field label="Client rate per shift (₹)" value={rate} onChangeText={setRate} keyboardType="number-pad" /> : null}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Start (YYYY-MM-DD)" value={start} onChangeText={setStart} /></View>
          <View style={{ flex: 1 }}><Field label="End (optional)" value={end} onChangeText={setEnd} placeholder="YYYY-MM-DD" /></View>
        </View>
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Access, parking, client preferences…" />
        {error ? <AppText variant="caption" tone="bad">{error}</AppText> : null}
        <AppText variant="caption">Changing the budget doesn’t re-split existing stages.</AppText>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
