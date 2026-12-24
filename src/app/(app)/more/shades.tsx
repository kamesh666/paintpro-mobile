import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import {
  CATALOGUE_BRANDS, describeMatch, findClosestInOtherBrands, loadBrandCatalogue, searchCatalogue, textColourFor, type BrandColour,
} from '@shared/services/brandColourCatalogue';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { FilterChips, SearchField } from '@/components/Controls';
import { NavBar } from '@/components/Chrome';
import { EmptyState } from '@/components/Surfaces';
import { useSavedShades } from '@/features/shades/savedShades';

const GROUPS: { value: string; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'Whites & Off-Whites', label: 'Whites' }, { value: 'Warm Neutrals & Beiges', label: 'Beiges' },
  { value: 'Grays & Charcoals', label: 'Greys' }, { value: 'Cool Blues & Teals', label: 'Blues' }, { value: 'Greens & Olives', label: 'Greens' },
  { value: 'Yellows & Ochres', label: 'Yellows' }, { value: 'Oranges & Peaches', label: 'Oranges' }, { value: 'Reds, Pinks & Terracotta', label: 'Reds' },
  { value: 'Purples & Violets', label: 'Purples' }, { value: 'Deep Accents', label: 'Deep' },
];

/** Shade book — the "Shade book" artboard. 10,500 real brand shades, copied unchanged from the web. */
export default function ShadeBook() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const sites = useSites();
  const { saved, toggle } = useSavedShades();
  const [all, setAll] = useState<BrandColour[]>([]);
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [brand, setBrand] = useState('all');
  const [group, setGroup] = useState('all');
  const [siteKey, setSiteKey] = useState('any');
  const [onlySaved, setOnlySaved] = useState(false);
  const [open, setOpen] = useState<BrandColour | null>(null);

  useEffect(() => { loadBrandCatalogue().then(setAll); }, []);
  const ongoing = (sites.data ?? []).filter((s) => s.status === 'Ongoing');
  const savedHere = useMemo(() => new Set(saved[siteKey] ?? []), [saved, siteKey]);
  const items = useMemo(() => {
    const r = searchCatalogue(all, { query: q, brands: brand === 'all' ? [] : [brand], group }).items;
    return onlySaved ? r.filter((c) => savedHere.has(c.id)) : r;
  }, [all, q, brand, group, onlySaved, savedHere]);
  const tile = (width - 32 - 16) / 3;
  const siteName = siteKey === 'any' ? 'General' : ongoing.find((s) => s.id === siteKey)?.site_name ?? 'Site';

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar transparent />
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <AppText variant="largeTitle" accessibilityRole="header">Shade book</AppText>
          <Pressable onPress={() => setOnlySaved((v) => !v)} accessibilityRole="button" accessibilityState={{ selected: onlySaved }}>
            <AppText variant="caption" tone={onlySaved ? 'acc' : 'ink3'} style={{ fontFamily: font.semibold }}>
              Saved for {siteName.split(' ')[0]} {savedHere.size}
            </AppText>
          </Pressable>
        </View>
        <SearchField value={q} onChange={setQ} placeholder="Shade name, code or #hex" />
      </View>
      <View style={{ gap: 6, paddingBottom: 8 }}>
        <FilterChips label="Brand" value={brand} onChange={setBrand}
          options={[{ value: 'all', label: 'All brands' }, ...CATALOGUE_BRANDS.map((b) => ({ value: b.brand, label: b.brand }))]} />
        <FilterChips label="Family" value={group} onChange={setGroup} options={GROUPS} />
        <FilterChips label="Save for" value={siteKey} onChange={setSiteKey}
          options={[{ value: 'any', label: 'General' }, ...ongoing.map((s) => ({ value: s.id, label: s.site_name }))]} />
      </View>
      {all.length === 0 ? <EmptyState title="Loading shades…" /> : items.length === 0 ? <EmptyState title="No match" body="Try a code like 7264, or a hex like #E8DCC4." /> : (
        <FlatList data={items} keyExtractor={(c) => c.id} numColumns={3} initialNumToRender={24} windowSize={7}
          columnWrapperStyle={{ gap: 8, paddingHorizontal: 16 }} contentContainerStyle={{ gap: 10, paddingBottom: 32 }}
          renderItem={({ item: c }) => (
            <Pressable onPress={() => setOpen(c)} accessibilityRole="button" accessibilityLabel={`${c.name}, ${c.brand} ${c.code}${savedHere.has(c.id) ? ', saved' : ''}`} style={{ width: tile }}>
              <View style={[styles.sw, { backgroundColor: c.hex, borderColor: colors.line }]}>
                {savedHere.has(c.id) ? <View style={styles.tick}><AppText style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>✓</AppText></View> : null}
              </View>
              <AppText numberOfLines={1} style={{ fontSize: 13, fontFamily: font.medium, color: colors.ink, marginTop: 4 }}>{c.name}</AppText>
              <AppText numberOfLines={1} variant="caption" style={{ fontSize: 11, lineHeight: 14 }}>{c.brand} · {c.code}</AppText>
            </Pressable>
          )} />
      )}
      <ShadeSheet shade={open} all={all} onClose={() => setOpen(null)} saved={open ? savedHere.has(open.id) : false} siteName={siteName}
        onToggle={() => open && toggle(siteKey, open.id)} onPick={setOpen} />
    </View>
  );
}

function ShadeSheet({ shade, all, onClose, saved, siteName, onToggle, onPick }: {
  shade: BrandColour | null; all: BrandColour[]; onClose: () => void; saved: boolean; siteName: string; onToggle: () => void; onPick: (c: BrandColour) => void;
}) {
  const { colors } = useTheme();
  const close = useMemo(() => (shade ? findClosestInOtherBrands(shade, all).slice(0, 4) : []), [shade, all]);
  if (!shade) return <Sheet visible={false} onClose={onClose}><View /></Sheet>;
  return (
    <Sheet scroll visible onClose={onClose}>
      <View style={[styles.big, { backgroundColor: shade.hex, borderColor: colors.line }]}>
        <AppText style={{ color: textColourFor(shade.hex), fontSize: 20, fontFamily: font.semibold }}>{shade.name}</AppText>
        <AppText style={{ color: textColourFor(shade.hex), fontSize: 13 }}>{shade.brand} · {shade.code} · {shade.hex}</AppText>
      </View>
      <AppText variant="caption">{shade.brandFamily || shade.group}</AppText>
      {close.length ? (
        <View style={{ gap: 6 }}>
          <AppText variant="label">Closest in other brands</AppText>
          {close.map(({ colour, deltaE }) => (
            <Pressable key={colour.id} onPress={() => onPick(colour)} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
              <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: colour.hex, borderWidth: 1, borderColor: colors.line }} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontSize: 14, fontFamily: font.medium }}>{colour.name}</AppText>
                <AppText variant="caption">{colour.brand} · {colour.code}</AppText>
              </View>
              <AppText variant="caption">{describeMatch(deltaE)}</AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={saved ? `Saved for ${siteName.split(' ')[0]}` : `Save for ${siteName.split(' ')[0]}`} variant={saved ? 'primary' : 'secondary'} style={{ flex: 1 }} onPress={onToggle} />
        <Button title="Share" icon="share" variant="secondary" onPress={() => Share.share({ message: `${shade.brand} ${shade.name} (${shade.code}) ${shade.hex}` })} />
      </View>
      <Button title="Try in visualiser" variant="ghost" onPress={() => { onClose(); router.push({ pathname: '/more/visualiser', params: { hex: shade.hex, name: shade.name } }); }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sw: { aspectRatio: 1, borderRadius: radius.control, borderWidth: 1 },
  tick: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(20,32,51,0.7)', alignItems: 'center', justifyContent: 'center' },
  big: { height: 140, borderRadius: radius.card, borderWidth: 1, padding: 16, justifyContent: 'flex-end' },
});
