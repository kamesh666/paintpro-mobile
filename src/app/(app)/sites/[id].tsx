import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { NavBar, Screen } from '@/components/Chrome';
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
import { useRole } from '@/auth/AuthProvider';

const TABS = ['Overview', 'Materials', 'Expenses', 'Photos', 'Stages', 'Planner', 'Estimate', 'Billing'] as const;
type Tab = (typeof TABS)[number];

/** Site detail: header + scrollable top tabs (canvas `.tt`). Billing is contractor-only. */
export default function SiteDetailScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const { colors } = useTheme();
  const data = useSitesWithMoney();
  const { can } = useRole();
  const tabs = TABS.filter((t) => (t !== 'Billing' && t !== 'Estimate') || can('clientPayments.manage'));
  const [active, setActive] = useState<Tab>(TABS.includes(tab as Tab) ? (tab as Tab) : 'Overview');
  const site = data.sites.find((s) => s.id === id);

  if (!site) {
    return (
      <Screen>
        <NavBar transparent />
        <EmptyState title={data.isPending ? 'Loading…' : 'Site not found'} body={data.isPending ? undefined : "It may be a site you're not assigned to."} />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={{ backgroundColor: colors.surface }}>
        <NavBar transparent title={site.site_name} />
        <AppText variant="caption" style={{ paddingHorizontal: 16, marginTop: -8, paddingBottom: 4 }} numberOfLines={1}>
          {site.site_type}{site.address ? ` · ${site.address}` : ''} · {site.client_name}
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist"
          contentContainerStyle={[styles.tt, { borderBottomColor: colors.line }]}>
          {tabs.map((t) => {
            const on = t === active;
            return (
              <Pressable key={t} onPress={() => setActive(t)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={[styles.tab, { borderBottomColor: on ? colors.accInk : 'transparent' }]}>
                <AppText style={{ fontSize: 14, fontFamily: on ? font.semibold : font.regular, color: on ? colors.accInk : colors.ink2 }}>{t}</AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {active === 'Overview' ? <OverviewTab site={site} />
        : active === 'Materials' ? <MaterialsTab site={site} />
        : active === 'Expenses' ? <ExpensesTab site={site} />
        : active === 'Photos' ? <PhotosTab site={site} />
        : active === 'Billing' && can('clientPayments.manage') ? <BillingTab site={site} />
        : active === 'Estimate' && can('clientPayments.manage') ? <EstimateTab site={site} />
        : active === 'Planner' ? <PlannerTab site={site} />
        : <StagesTab site={site} />}
    </View>
  );
}

const styles = StyleSheet.create({
  tt: { gap: 20, paddingHorizontal: 16, borderBottomWidth: 1 },
  tab: { paddingTop: 11, paddingBottom: 10, borderBottomWidth: 2, minHeight: 44, justifyContent: 'center' },
});
