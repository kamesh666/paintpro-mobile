import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { ActionBar, NavBar, Screen, ScreenHeader } from '@/components/Chrome';
import { Button } from '@/components/Button';
import { FilterChips } from '@/components/Controls';
import { PillAction, TileRow } from '@/components/Blocks';
import type { IconName } from '@/components/Icon';
import { EmptyState } from '@/components/Surfaces';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { OverviewTab } from '@/features/sites/tabs/OverviewTab';
import { MaterialsTab } from '@/features/sites/tabs/MaterialsTab';
import { ExpensesTab } from '@/features/sites/tabs/ExpensesTab';
import { PhotosTab } from '@/features/sites/tabs/PhotosTab';
import { StagesTab } from '@/features/sites/tabs/StagesTab';
import { BillingTab } from '@/features/sites/tabs/BillingTab';
import { EstimateTab } from '@/features/sites/tabs/EstimateTab';
import { PlannerTab } from '@/features/sites/tabs/PlannerTab';
import { CrewTab } from '@/features/sites/tabs/CrewTab';
import { DailyReportsTab } from '@/features/sites/tabs/DailyReportsTab';
import { useRole } from '@/auth/AuthProvider';
import { ScreenSkeleton } from '@/components/Skeleton';

const TABS = ['Overview', 'Crew & shifts', 'Stages', 'Planner', 'Daily reports', 'Billing', 'Materials', 'Expenses', 'Estimate', 'Photos'] as const;
type Tab = (typeof TABS)[number];

/** Four sections, like a big app's top-level choices; the old tabs become sub-tabs inside them. */
const SECTIONS = {
  Overview: ['Overview'],
  Work: ['Crew & shifts', 'Stages', 'Planner', 'Daily reports'],
  Money: ['Billing', 'Materials', 'Expenses', 'Estimate'],
  Photos: ['Photos'],
} as const satisfies Record<string, readonly Tab[]>;
type Section = keyof typeof SECTIONS;
const SECTION_ICON: Record<Section, IconName> = { Overview: 'today', Work: 'workEntry', Money: 'pay', Photos: 'camera' };
const sectionOf = (t: Tab) => (Object.keys(SECTIONS) as Section[]).find((k) => (SECTIONS[k] as readonly Tab[]).includes(t))!;

/**
 * Project detail: back link, title with an Edit pill, four section tiles (Overview · Work · Money ·
 * Photos) with sub-tabs, and a bottom action bar instead of the app tab bar. Billing and Estimate are
 * contractor-only; shift-billed (Labour-Based) sites have no Stages, Planner or Estimate.
 */
export default function SiteDetailScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { colors } = useTheme();
  const data = useSitesWithMoney();
  const { can } = useRole();
  // Old links say a tab ("Materials"); a section name ("Money") opens its first tab.
  const initial: Tab = TABS.includes(tab as Tab) ? (tab as Tab) : tab && tab in SECTIONS ? SECTIONS[tab as Section][0] : 'Overview';
  const [picked, setPicked] = useState<Tab>(initial);
  const [addMaterial, setAddMaterial] = useState(false);
  const site = data.sites.find((s) => s.id === id);
  const shiftBilled = site?.site_type === 'Labour-Based';
  const allowed = (t: Tab) => ((t !== 'Billing' && t !== 'Estimate') || can('clientPayments.manage'))
    && !(shiftBilled && (t === 'Stages' || t === 'Planner' || t === 'Estimate'));
  const active: Tab = allowed(picked) ? picked : 'Overview';
  const section = sectionOf(active);
  const subTabs = (SECTIONS[section] as readonly Tab[]).filter(allowed);
  const go = (t: Tab) => { setAddMaterial(false); setPicked(t); };
  const goSection = (sec: Section) => go((SECTIONS[sec] as readonly Tab[]).filter(allowed)[0] ?? 'Overview');

  if (!site) {
    return (
      <Screen>
        <NavBar transparent />
        {data.isPending ? <ScreenSkeleton /> : <EmptyState title="Site not found" body="It may be a site you're not assigned to." />}
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader back="Projects" onBack={() => router.dismissTo('/sites')} title={site.site_name} right={can('sites.manage') ? (
        <PillAction label="Edit" icon="edit" accessibilityLabel={`Edit ${site.site_name} details`}
          onPress={() => router.push({ pathname: '/sites/edit', params: { id: site.id } })} />
      ) : undefined} />
      <AppText variant="caption" style={{ paddingHorizontal: 20, marginTop: -4, paddingBottom: 10 }} numberOfLines={1}>
        {site.site_type}{site.address ? ` · ${site.address}` : ''} · {site.client_name}
      </AppText>
      <View style={{ paddingBottom: 10, gap: 10 }}>
        <TileRow label="Project sections" value={section} onPress={(k) => goSection(k as Section)}
          tiles={(Object.keys(SECTIONS) as Section[]).map((k) => ({ key: k, label: k, icon: SECTION_ICON[k] }))} />
        {subTabs.length > 1 ? <FilterChips label={`${section} sections`} value={active} onChange={go} options={subTabs.map((t) => ({ value: t, label: t }))} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        {active === 'Overview' ? <OverviewTab site={site} />
          : active === 'Materials' ? <MaterialsTab site={site} startAdding={addMaterial} />
          : active === 'Expenses' ? <ExpensesTab site={site} />
          : active === 'Photos' ? <PhotosTab site={site} />
          : active === 'Billing' ? <BillingTab site={site} />
          : active === 'Estimate' ? <EstimateTab site={site} />
          : active === 'Planner' ? <PlannerTab site={site} />
          : active === 'Crew & shifts' ? <CrewTab site={site} />
          : active === 'Daily reports' ? <DailyReportsTab site={site} />
          : <StagesTab site={site} />}
      </View>
      {section === 'Overview' || section === 'Work' ? (
        <WorkActions onMark={can('attendance.mark') && site.status === 'Ongoing' ? () => router.push({ pathname: '/attendance', params: { site: site.id, at: String(Date.now()) } }) : null}
          onAddMaterial={can('field.add') ? () => { setPicked('Materials'); setAddMaterial(true); } : null} />
      ) : null}
    </View>
  );
}

/** Action bar on Overview and Work: mark today's attendance here, or add material. */
function WorkActions({ onMark, onAddMaterial }: { onMark: (() => void) | null; onAddMaterial: (() => void) | null }) {
  if (!onMark && !onAddMaterial) return null;
  return (
    <ActionBar>
      {onAddMaterial ? <Button title="Add material" icon="plus" variant={onMark ? 'secondary' : 'primary'} style={{ flex: 1 }} onPress={onAddMaterial} /> : null}
      {onMark ? <Button title="Mark attendance" icon="attendance" style={{ flex: 1.3 }} onPress={onMark} /> : null}
    </ActionBar>
  );
}
