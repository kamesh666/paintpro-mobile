import { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Bar } from '@/components/Bar';
import { FilterChips, SearchField } from '@/components/Controls';
import { NavBar, Screen } from '@/components/Chrome';
import { Sheet } from '@/components/Sheet';
import { Card, Chip, EmptyState, FigureGrid, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { useSitesWithMoney } from '@/features/sites/useSiteData';
import { itemTotals, levelChip, siteMaterialLines, type ItemTotal } from '@/features/materials/logic';
import { ListSkeleton } from '@/components/Skeleton';
import { shadeText } from '@/features/shades/materialShade';
import { ShadeTag } from '@/features/shades/ShadeTag';

type View_ = 'sites' | 'items';
type Scope = 'Ongoing' | 'all';

const qtyText = (q: number) => q.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Materials across all sites: spend against each site's budget, and what has been bought where. */
export default function MaterialsScreen() {
  const { can } = useRole();
  const data = useSitesWithMoney();
  const params = useLocalSearchParams<{ q?: string }>();
  const [view, setView] = useState<View_>(params.q ? 'items' : 'sites');
  const [scope, setScope] = useState<Scope>(params.q ? 'all' : 'Ongoing');
  const [q, setQ] = useState(params.q ?? '');
  const [open, setOpen] = useState<ItemTotal | null>(null);
  const budgets = can('profitability.view');

  const sites = useMemo(() => data.sites.filter((s) => scope === 'all' || s.status === scope), [data.sites, scope]);
  const siteIds = useMemo(() => new Set(sites.map((s) => s.id)), [sites]);
  const mats = useMemo(() => (data.ledger?.materials ?? []).filter((m) => siteIds.has(m.site_id)), [data.ledger, siteIds]);
  const lines = useMemo(() => siteMaterialLines(sites, mats, data.attendance, data.ledger?.expenses ?? []), [sites, mats, data.attendance, data.ledger]);
  const items = useMemo(() => itemTotals(mats), [mats]);
  const siteName = useMemo(() => new Map(data.sites.map((s) => [s.id, s.site_name])), [data.sites]);

  const spent = lines.reduce((s, l) => s + l.spent, 0);
  const toClaim = lines.reduce((s, l) => s + l.toClaim, 0);
  const alerts = budgets ? lines.filter((l) => l.level === 'over' || l.level === 'slight') : [];
  const near = budgets ? lines.filter((l) => l.level === 'near') : [];
  const needle = q.trim().toLowerCase();
  const shownItems = needle ? items.filter((i) => `${i.name} ${i.brand} ${i.category} ${i.shades.map(shadeText).join(' ')}`.toLowerCase().includes(needle)) : items;
  const openSite = (id: string) => router.push({ pathname: '/sites/[id]', params: { id, tab: 'Materials' } });

  return (
    <View style={{ flex: 1 }}>
      <Screen contentGap={14} refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={data.refetch} />}>
        <NavBar transparent />
        <View style={{ paddingHorizontal: 16 }}>
          <AppText variant="largeTitle" accessibilityRole="header">Materials</AppText>
          <AppText variant="caption">Across {scope === 'all' ? 'all' : 'ongoing'} sites</AppText>
        </View>
        <FigureGrid figures={[
          { label: 'Your cost', value: formatINR(spent) },
          { label: 'To claim from clients', value: formatINR(toClaim), tone: toClaim ? 'warn' : undefined },
          ...(budgets ? [{ label: 'Over budget', value: String(alerts.length), unit: alerts.length === 1 ? 'site' : 'sites', tone: alerts.length ? 'bad' as const : 'ok' as const }] : []),
          { label: 'Items bought', value: String(items.length) },
        ]} />

        {alerts.length || near.length ? (
          <Card padded style={{ gap: 8 }}>
            <AppText variant="bodyMedium" tone={alerts.length ? 'bad' : 'warn'}>
              {alerts.length ? `${alerts.length} ${alerts.length === 1 ? 'site is' : 'sites are'} over the material budget` : `${near.length} ${near.length === 1 ? 'site is' : 'sites are'} close to the material budget`}
            </AppText>
            {[...alerts, ...near].slice(0, 4).map((l) => (
              <AppText key={l.site.id} variant="caption" onPress={() => openSite(l.site.id)}>
                {l.site.site_name}: {formatINR(l.spent)} of {formatINR(l.budget)}{l.over ? `, ${formatINR(l.over)} over` : ''}
              </AppText>
            ))}
          </Card>
        ) : null}

        <FilterChips label="Show" value={view} onChange={setView} options={[{ value: 'sites', label: `By site ${lines.length}` }, { value: 'items', label: `By item ${items.length}` }]} />
        <FilterChips label="Sites" value={scope} onChange={setScope} options={[{ value: 'Ongoing', label: 'Ongoing sites' }, { value: 'all', label: 'All sites' }]} />

        {data.isPending ? <ListSkeleton /> : view === 'sites' ? (
          lines.length === 0 ? <EmptyState title="No materials yet" body="Add materials from a project’s Materials tab." /> : (
            <ListGroup>
              {lines.map((l) => {
                const chip = levelChip(l.level, l.pct);
                return (
                  <ListRow key={l.site.id} title={l.site.site_name} chevron onPress={() => openSite(l.site.id)}
                    subtitle={`${l.bills} ${l.bills === 1 ? 'bill' : 'bills'}${budgets && l.budget ? ` · budget ${formatINR(l.budget)}` : ''}${l.toClaim ? ` · ${formatINR(l.toClaim)} to claim` : ''}`}
                    right={<View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <AppText variant="title3" numeric>{formatINR(l.spent)}</AppText>
                      {budgets ? <Chip label={chip.label} tone={chip.tone} /> : null}
                    </View>} />
                );
              })}
            </ListGroup>
          )
        ) : (
          <>
            <View style={{ paddingHorizontal: 16 }}><SearchField value={q} onChange={setQ} placeholder="Search item, brand or shade" /></View>
            {shownItems.length === 0 ? <EmptyState title={items.length ? 'Nothing matches' : 'No materials yet'} /> : (
              <ListGroup>
                {shownItems.map((i) => (
                  <ListRow key={i.key} title={i.name} chevron onPress={() => setOpen(i)}
                    subtitle={`${qtyText(i.qty)} ${i.unit} · ${i.sites.length} ${i.sites.length === 1 ? 'site' : 'sites'} · avg ${formatINR(i.rate)}/${i.unit}`}
                    below={i.shades[0] ? <ShadeTag shade={i.shades[0]} more={i.shades.length - 1} /> : null}
                    right={<AppText variant="title3" numeric>{formatINR(i.cost)}</AppText>} />
                ))}
              </ListGroup>
            )}
          </>
        )}

        {budgets && view === 'sites' ? (
          <AppText variant="caption" style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
            Your cost leaves out material the client pays back or supplies. A site’s material budget is the estimate saved on it, or 35% of a contract’s value (same rule as the web).
          </AppText>
        ) : null}
      </Screen>

      <Sheet scroll visible={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {open ? (
          <View style={{ gap: 12 }}>
            <AppText variant="caption" style={{ fontSize: 14 }}>
              {open.brand} · {open.category} · {qtyText(open.qty)} {open.unit} for {formatINR(open.cost)} · last sent {format(parseISO(open.lastDate), 'd MMM')}
            </AppText>
            {open.shades.length ? (
              <View style={{ gap: 10 }}>
                <SectionTitle title={open.shades.length === 1 ? 'Shade' : 'Shades'} />
                {open.shades.map((h) => (
                  <View key={`${h.brand}|${h.color_code}|${h.shade_name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}><ShadeTag shade={h} large /></View>
                    <AppText variant="bodyMedium" numeric>{qtyText(h.qty)} {open.unit}</AppText>
                  </View>
                ))}
              </View>
            ) : null}
            <SectionTitle title="Where it went" />
            {open.sites.map((s) => (
              <View key={s.siteId} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <AppText variant="bodyMedium" style={{ flex: 1 }} onPress={() => { setOpen(null); openSite(s.siteId); }}>{siteName.get(s.siteId) ?? 'Site'}</AppText>
                  <AppText variant="bodyMedium" numeric>{qtyText(s.qty)} {open.unit} · {formatINR(s.cost)}</AppText>
                </View>
                <Bar segments={[{ pct: open.cost ? (s.cost / open.cost) * 100 : 0, tone: 'acc' }]} />
              </View>
            ))}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
