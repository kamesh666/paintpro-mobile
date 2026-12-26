import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { findCatalogueColour, loadBrandCatalogue, type BrandColour } from '@shared/services/brandColourCatalogue';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { hasShade, shadeText, suggestShades, type ShadeRef } from './materialShade';

/** The shade catalogue, read only when a screen has a shade to show. */
function useCatalogue(wanted: boolean) {
  const [all, setAll] = useState<BrandColour[] | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    loadBrandCatalogue().then((c) => { if (live) setAll(c); }).catch(() => {});
    return () => { live = false; };
  }, [wanted]);
  return all;
}

function Dot({ hex, size }: { hex?: string; size: number }) {
  const { colors } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: colors.line2, backgroundColor: hex ?? 'transparent', borderStyle: hex ? 'solid' : 'dashed' }} />;
}

/** Colour dot, shade name and code, as on the web. An empty ring means the colour isn't in the catalogue. */
export function ShadeTag({ shade, large, more = 0 }: { shade: ShadeRef; large?: boolean; more?: number }) {
  const { colors } = useTheme();
  const shown = hasShade(shade);
  const all = useCatalogue(shown);
  if (!shown) return null;
  const hex = all ? findCatalogueColour(all, { brand: shade.brand, code: shade.color_code, name: shade.shade_name })?.hex : undefined;
  const name = shade.shade_name?.trim(), code = shade.color_code?.trim();
  return (
    <View accessible accessibilityLabel={`Shade ${shadeText(shade)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: large ? 12 : 6 }}>
      <Dot hex={hex} size={large ? 40 : 14} />
      {large ? (
        <View style={{ flex: 1 }}>
          <AppText variant="bodyMedium">{name || 'Shade'}</AppText>
          {code ? <AppText variant="caption" selectable>Code: <AppText variant="caption" style={{ fontFamily: font.semibold, color: colors.ink }}>{code}</AppText></AppText> : null}
        </View>
      ) : (
        <AppText variant="caption" numberOfLines={2} style={{ flex: 1 }}>
          {name ? `${name}${code ? ' · ' : ''}` : ''}
          {code ? <AppText variant="caption" style={{ fontFamily: font.semibold, color: colors.ink }}>{code}</AppText> : null}
          {more > 0 ? `  +${more} more` : ''}
        </AppText>
      )}
    </View>
  );
}

/** Under the shade boxes: the matched colour, or shades to pick from while typing. */
export function ShadeSuggestions({ shade, onPick }: { shade: { brand: string; shade_name: string; color_code: string }; onPick: (c: BrandColour) => void }) {
  const { colors } = useTheme();
  const all = useCatalogue(hasShade(shade));
  if (!all || !hasShade(shade)) return null;
  const match = findCatalogueColour(all, { brand: shade.brand, code: shade.color_code, name: shade.shade_name });
  if (match && match.name === shade.shade_name && match.code === shade.color_code) return <ShadeTag shade={shade} large />;
  const list = suggestShades(all, shade.color_code.trim() || shade.shade_name, shade.brand);
  if (!list.length) return <AppText variant="caption">Not in the shade book. It will be saved as you typed it.</AppText>;
  return (
    <View style={{ gap: 2 }}>
      <AppText variant="caption">Tap to pick</AppText>
      {list.map((c) => (
        <Pressable key={c.id} onPress={() => onPick(c)} accessibilityRole="button" accessibilityLabel={`${c.name}, ${c.brand} ${c.code}`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 12, paddingHorizontal: 8, backgroundColor: pressed ? colors.wash2 : 'transparent' })}>
          <Dot hex={c.hex} size={28} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyMedium" numberOfLines={1}>{c.name}</AppText>
            <AppText variant="caption" numberOfLines={1}>{`${c.brand} · ${c.code}`}</AppText>
          </View>
        </Pressable>
      ))}
    </View>
  );
}
