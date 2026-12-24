import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEngineers, useLinkSiteToEngineer } from '@/data/repositories/phase3Repos';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { NavBar, Screen } from '@/components/Chrome';
import { Chip, EmptyState, FigureGrid, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { portfolio } from '@/features/engineers/logic';
import { phoneLinks } from '@/features/painters/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { EngineerSheet } from '@/features/engineers/EngineerSheet';
import { ScreenSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

export default function EngineerDetail() {
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const q = useEngineers();
  const data = useSitesWithMoney();
  const link = useLinkSiteToEngineer();
  const [editing, setEditing] = useState(false);
  const [linking, setLinking] = useState(false);
  const e = q.data?.find((x) => x.id === id);
  const p = useMemo(() => (e ? portfolio(e, data.sites, data.attendance, data.ledger?.payments ?? []) : null), [e, data]);

  if (!e || !p) return <Screen><NavBar transparent />{q.isPending ? <ScreenSkeleton /> : <EmptyState title="Not found" />}</Screen>;
  const links = phoneLinks(e.phone_number);
  const linkedIds = new Set(p.rows.map((r) => r.site.id));

  return (
    <Screen>
      <NavBar title={e.name} right={
        <Pressable accessibilityRole="button" accessibilityLabel="Edit" onPress={() => setEditing(true)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="edit" size={20} color={colors.ink} />
        </Pressable>} />
      <AppText variant="caption" style={{ paddingHorizontal: 16 }}>{e.entity_type}{e.company_name ? ` · ${e.company_name}` : ''} · {Number(e.commission_rate_percent)}% commission</AppText>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
        <Button title="Call" variant="secondary" compact style={{ flex: 1 }} disabled={!links.valid} onPress={() => Linking.openURL(links.tel)} />
        <Button title="WhatsApp" variant="secondary" compact style={{ flex: 1 }} disabled={!links.valid} onPress={() => Linking.openURL(links.whatsapp)} />
      </View>
      <FigureGrid figures={[
        { label: 'Work referred', value: formatINR(p.value) }, { label: 'Commission', value: formatINR(p.commission) },
        { label: 'Received from clients', value: formatINR(p.received), tone: 'ok' }, { label: 'Still due', value: formatINR(p.due), tone: p.due ? 'warn' : undefined },
      ]} />
      <View style={{ gap: 8 }}>
        <SectionTitle title={`Sites · ${p.active} running`} action="Link a site" onAction={() => setLinking(true)} />
        {p.rows.length === 0 ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>No sites linked yet.</AppText> : (
          <ListGroup>
            {p.rows.map((r) => (
              <ListRow key={r.site.id} title={r.site.site_name} subtitle={`${r.site.client_name} · ${formatINR(r.received)} received`} chevron
                onPress={() => router.push({ pathname: '/sites/[id]', params: { id: r.site.id } })}
                right={<View style={{ alignItems: 'flex-end', gap: 4 }}><AppText variant="title3" numeric>{formatINR(r.value)}</AppText><Chip label={r.site.status} tone={r.site.status === 'Ongoing' ? 'acc' : 'mute'} /></View>} />
            ))}
          </ListGroup>
        )}
      </View>
      <EngineerSheet value={editing ? e : null} onClose={() => setEditing(false)} />
      <Sheet scroll visible={linking} onClose={() => setLinking(false)} title="Link a site">
        {data.sites.filter((s) => !linkedIds.has(s.id)).slice(0, 30).map((s) => (
          <ListRow key={s.id} title={s.site_name} subtitle={s.client_name}
            onPress={() => link.mutate({ siteId: s.id, engineerId: e.id }, {
              onSuccess: () => setLinking(false), onError: (err) => toast.error("Couldn't link", (err as Error).message) })} />
        ))}
      </Sheet>
    </Screen>
  );
}
