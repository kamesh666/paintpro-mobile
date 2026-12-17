import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import Storage from '@/data/kvStore';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { SearchField } from '@/components/Controls';
import { NavBar, Screen } from '@/components/Chrome';
import { EmptyState, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';
import { moduleGroups } from '@/features/more/modules';
import { itemTotals } from '@/features/materials/logic';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { KIND_LABEL, searchAll, type SearchSources } from '@/features/search/search';
import { loadBrandCatalogue, type BrandColour } from '@shared/services/brandColourCatalogue';

const RECENT_KEY = 'paintpro.recentSearches.v1';
const readRecent = (): string[] => { try { return JSON.parse(Storage.getItemSync(RECENT_KEY) ?? '[]') as string[]; } catch { return []; } };

/** Extra places that aren't More tiles. */
const SETTINGS: { key: string; label: string; items: string[]; href: Href }[] = [
  { key: 'settings', label: 'Settings', items: ['Theme', 'Sync', 'Sign out', 'Phone reminders'], href: '/more/settings' },
  { key: 'business', label: 'Business details', items: ['GSTIN', 'PAN', 'Bank', 'UPI', 'Quotation terms', 'Mobile', 'Email'], href: '/more/business' },
  { key: 'notifications', label: 'Notifications', items: ['Alerts', 'Reminders'], href: '/notifications' },
];

/** Search everything on the phone: projects, workers, tools, materials, client payments and shades. */
export default function SearchScreen() {
  const { colors } = useTheme();
  const { can } = useRole();
  const data = useSitesWithMoney();
  const today = useTodayData();
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [shades, setShades] = useState<BrandColour[]>([]);
  useEffect(() => { loadBrandCatalogue().then(setShades).catch(() => {}); }, []);

  const src = useMemo<SearchSources>(() => {
    const names = new Map(data.sites.map((s) => [s.id, s.site_name]));
    const tiles = moduleGroups.flatMap((g) => g.tiles).filter((t) => t.route && (!t.needs || can(t.needs)))
      .map((t) => ({ key: t.key, label: t.label, items: t.items, href: t.route! }));
    return {
      sites: data.sites,
      workers: today.data?.labours ?? [],
      tools: [...tiles, ...SETTINGS.filter((x) => x.key !== 'business' || can('business.settings'))],
      materials: itemTotals(data.ledger?.materials ?? []).map((i) => ({
        key: i.key, name: i.name, unit: i.unit, brand: i.brand, category: i.category, qty: i.qty, siteCount: i.sites.length,
        onlySiteId: i.sites.length === 1 ? i.sites[0].siteId : null,
      })),
      payments: data.ledger?.payments ?? null,
      shades,
      siteName: (id) => names.get(id) ?? 'Site',
    };
  }, [data.sites, data.ledger, today.data, shades, can]);

  const groups = useMemo(() => searchAll(q, src), [q, src]);
  const loading = data.isPending || today.isPending;

  const remember = (term: string) => {
    const t = term.trim();
    if (t.length < 2) return;
    const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 6);
    setRecent(next);
    Storage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
  };
  const go = (href: Href) => { remember(q); Keyboard.dismiss(); router.push(href); };
  const clearRecent = () => { setRecent([]); Storage.setItem(RECENT_KEY, '[]').catch(() => {}); };

  return (
    <Screen contentGap={14} keyboardDismissMode="on-drag">
      <NavBar title="Search" />
      <View style={{ paddingHorizontal: 16 }}>
        <SearchField value={q} onChange={setQ} placeholder="Projects, workers, materials, ₹ amounts, shades" autoFocus onSubmit={() => remember(q)} />
      </View>

      {q.trim().length < 2 ? (
        <View style={{ gap: 8 }}>
          {recent.length ? (
            <>
              <SectionTitle title="Recent" action="Clear" onAction={clearRecent} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
                {recent.map((r) => (
                  <Pressable key={r} accessibilityRole="button" accessibilityLabel={`Search ${r}`} onPress={() => setQ(r)}
                    style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.wash2 }}>
                    <AppText>{r}</AppText>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          <AppText variant="caption" style={{ paddingHorizontal: 16 }}>
            Try a client or project name, a worker’s name or phone number, a material like “putty”, an amount like 20000, a UPI reference, or a shade code like 7264.
          </AppText>
        </View>
      ) : loading ? <ListSkeleton rows={6} /> : groups.length === 0 ? (
        <EmptyState title="Nothing found" body={`No project, worker, material, payment or shade matches “${q.trim()}”.`} />
      ) : groups.map((g) => (
        <View key={g.kind} style={{ gap: 6 }}>
          <SectionTitle title={`${KIND_LABEL[g.kind]}${g.more ? ` · ${g.hits.length + g.more}` : ''}`} />
          <ListGroup>
            {g.hits.map((h) => (
              <ListRow key={`${g.kind}-${h.id}`} title={h.title} subtitle={h.sub} chevron onPress={() => go(h.href)}
                left={h.swatch ? <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: h.swatch, borderWidth: 1, borderColor: colors.line }} /> : undefined} />
            ))}
          </ListGroup>
          {g.more ? <AppText variant="caption" style={{ paddingHorizontal: 16 }}>{g.more} more: type a little more to narrow it down.</AppText> : null}
        </View>
      ))}
      <View style={{ height: 40 }} />
    </Screen>
  );
}
