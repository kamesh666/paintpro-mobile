import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { NavBar, Screen, ScreenHeader } from '@/components/Chrome';
import { FilterChips } from '@/components/Controls';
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
import { font } from '@/theme/tokens';
import { useRole } from '@/auth/AuthProvider';
import { ScreenSkeleton } from '@/components/Skeleton';

const TABS = ['Overview', 'Crew & shifts', 'Materials', 'Expenses', 'Photos', 'Stages', 'Planner', 'Estimate', 'Billing'] as const;
type Tab = (typeof TABS)[number];

/**
 * Project detail: back link, large title with Edit, pill section tabs (Mobile app artboards). Billing is contractor-only.
 * Shift-billed (Labour-Based) sites have no Stages, Planner or Estimate.
 */
export default function SiteDetailScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const { colors } = useTheme();
  const data = useSitesWithMoney();
  const { can } = useRole();
  const [picked, setActive] = useState<Tab>(TABS.includes(tab as Tab) ? (tab as Tab) : 'Overview');
  const site = data.sites.find((s) => s.id === id);
  // Shift-billed sites are paid per shift, so stages, the stage planner and a quote don't apply.
  const shiftBilled = site?.site_type === 'Labour-Based';
  const tabs = TABS.filter((t) => ((t !== 'Billing' && t !== 'Estimate') || can('clientPayments.manage'))
    && !(shiftBilled && (t === 'Stages' || t === 'Planner' || t === 'Estimate')));
  const active: Tab = tabs.includes(picked) ? picked : 'Overview';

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
      <ScreenHeader back="Projects" title={site.site_name} right={can('sites.manage') ? (
        <Pressable onPress={() => router.push({ pathname: '/sites/edit', params: { id: site.id } })} accessibilityRole="button"
          accessibilityLabel={`Edit ${site.site_name} details`} hitSlop={8}
          style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.wash2 }}>
          <AppText tone="acc" style={{ fontFamily: font.semibold, fontSize: 15 }}>Edit</AppText>
        </Pressable>
      ) : undefined} />
      <AppText variant="caption" style={{ paddingHorizontal: 20, marginTop: -4, paddingBottom: 10 }} numberOfLines={1}>
        {site.site_type}{site.address ? ` · ${site.address}` : ''} · {site.client_name}
      </AppText>
      <View style={{ paddingBottom: 10 }}>
        <FilterChips label="Project sections" value={active} onChange={setActive} options={tabs.map((t) => ({ value: t, label: t }))} />
      </View>
      {active === 'Overview' ? <OverviewTab site={site} />
        : active === 'Materials' ? <MaterialsTab site={site} />
        : active === 'Expenses' ? <ExpensesTab site={site} />
        : active === 'Photos' ? <PhotosTab site={site} />
        : active === 'Billing' && can('clientPayments.manage') ? <BillingTab site={site} />
        : active === 'Estimate' && can('clientPayments.manage') ? <EstimateTab site={site} />
        : active === 'Planner' ? <PlannerTab site={site} />
        : active === 'Crew & shifts' ? <CrewTab site={site} />
        : <StagesTab site={site} />}
    </View>
  );
}
