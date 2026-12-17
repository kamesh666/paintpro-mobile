import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { format } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useCreateSite, useServerFeatures } from '@/data/repositories/siteRepos';
import { SiteLocationField, type SiteLocation } from '@/features/sites/SiteLocationField';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { COMPOSITE_WORK_PRESETS } from '@shared/lib/calculators/stage-allocator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Banner, NavBar } from '@/components/Chrome';
import { useToast } from '@/components/Toast';

type SiteType = 'Contract' | 'Labour-Based';

/** New site — the "New site" artboard (contractor, needs internet). */
export default function NewSiteScreen() {
  const toast = useToast();
  const { can } = useRole();
  const { colors } = useTheme();
  const { online } = useSync();
  const create = useCreateSite();
  const features = useServerFeatures();
  const canLocate = features.data?.siteLocation === true;
  const [location, setLocation] = useState<SiteLocation | null>(null);
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [address, setAddress] = useState('');
  const [type, setType] = useState<SiteType>('Contract');
  const [budget, setBudget] = useState('');
  const [rate, setRate] = useState('');
  const [start, setStart] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [stages, setStages] = useState(true);
  const [preset, setPreset] = useState(COMPOSITE_WORK_PRESETS[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);

  if (!can('sites.manage')) return <Redirect href="/sites" />;

  const submit = () => {
    setError(null);
    const b = Number(budget.replace(/[,₹\s]/g, '') || 0);
    const r = rate ? Number(rate.replace(/[,₹\s]/g, '')) : null;
    if (name.trim().length < 2) return setError('Enter the site name.');
    if (client.trim().length < 2) return setError('Enter the client name.');
    if (!Number.isFinite(b) || b < 0) return setError('Budget must be a number.');
    if (type === 'Labour-Based' && (!r || r <= 0)) return setError('Enter what you bill the client per shift.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return setError('Start date must be YYYY-MM-DD.');
    if (stages && b <= 0) return setError('Stages split the budget, so enter a budget or turn stages off.');
    create.mutate({
      site_name: name.trim(), client_name: client.trim(), address: address.trim(), site_type: type,
      total_budget: b, client_rate_per_shift: r, start_date: start, presetId: stages ? preset : null,
      location: canLocate && location ? location : undefined,
    }, {
      onSuccess: (id) => router.replace({ pathname: '/sites/[id]', params: { id } }),
      onError: (e) => toast.error("Couldn't create the site", (e as Error).message),
    });
  };

  const typeCard = (t: SiteType, title: string, sub: string) => {
    const on = type === t;
    return (
      <Pressable onPress={() => setType(t)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${sub}`}
        style={{ flex: 1, borderWidth: on ? 2 : 1, borderColor: on ? colors.acc : colors.line2, backgroundColor: on ? colors.chipAccBg : colors.surface,
          borderRadius: 8, padding: on ? 10 : 11, gap: 2 }}>
        <AppText variant="title3" tone={on ? 'acc' : 'ink'}>{title}</AppText>
        <AppText variant="caption">{sub}</AppText>
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar title="New site" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {!online ? <Banner>Needs internet to create a site.</Banner> : null}
        <Field label="Site name" value={name} onChangeText={setName} />
        <Field label="Client" value={client} onChangeText={setClient} />
        <Field label="Address" value={address} onChangeText={setAddress} />
        <SiteLocationField value={location} onChange={setLocation} disabledReason={features.data?.siteLocation === false ? "Needs a one-time database update before locations can be saved." : null} />
        <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Site type">
          <AppText variant="label">Site type</AppText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {typeCard('Contract', 'Contract', 'Fixed price, you buy material')}
            {typeCard('Labour-Based', 'Labour-based', 'Billed per shift')}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Total budget (₹)" value={budget} onChangeText={setBudget} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Start (YYYY-MM-DD)" value={start} onChangeText={setStart} /></View>
        </View>
        {type === 'Labour-Based' ? <Field label="Client rate per shift (₹)" value={rate} onChangeText={setRate} keyboardType="number-pad" /> : null}
        <View style={{ padding: 12, borderRadius: 8, backgroundColor: colors.wash, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="title3">Add standard stages</AppText>
              <AppText variant="caption">Labour budget split by work weight, same as the web.</AppText>
            </View>
            <Switch value={stages} onValueChange={setStages} accessibilityLabel="Add standard stages" trackColor={{ true: colors.acc, false: colors.line2 }} />
          </View>
          {stages ? COMPOSITE_WORK_PRESETS.map((p) => {
            const on = p.id === preset;
            return (
              <Pressable key={p.id} onPress={() => setPreset(p.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ padding: 10, borderRadius: radius.control, borderWidth: 1, borderColor: on ? colors.acc : colors.line, backgroundColor: colors.surface }}>
                <AppText variant="bodyMedium" tone={on ? 'acc' : 'ink'} style={{ fontSize: 14 }}>{p.name}</AppText>
                <AppText variant="caption">{p.suggestedStages.length} stages</AppText>
              </Pressable>
            );
          }) : null}
        </View>
        {error ? <AppText variant="caption" tone="bad">{error}</AppText> : null}
        <Button title="Create site" onPress={submit} loading={create.isPending} disabled={!online} full />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
