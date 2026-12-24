import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSites } from '@/data/repositories/sitesRepo';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { Banner, NavBar, Screen } from '@/components/Chrome';
import { FilterChips, OptionRow } from '@/components/Controls';
import { Card, ListGroup, ListRow } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { LIGHTS, LIKES, MOODS, ROOMS, suggestSchemes, type Like, type Mood, type PhotoLook, type RoomType } from '@/features/shades/colourEngine';
import { matchScheme, schemeText, type MatchedShade } from '@/features/shades/colourIdeas';
import { lookAtPhoto } from '@/features/shades/photoLook';
import { useSavedShades } from '@/features/shades/savedShades';
import { CATALOGUE_BRANDS, describeMatch, loadBrandCatalogue, type BrandColour } from '@shared/services/brandColourCatalogue';

const BRANDS = [{ value: 'all', label: 'All brands' }, ...CATALOGUE_BRANDS.map((b) => ({ value: b.brand as string, label: b.brand as string }))];
const PER_PAGE = 3;

/** Colour ideas: a photo in, colour schemes out, matched to real shades. All on the phone, so it works offline. */
export default function ColourIdeasScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const sites = useSites();
  const { saved, toggle } = useSavedShades();
  const [all, setAll] = useState<BrandColour[]>([]);
  const [room, setRoom] = useState<RoomType>('Living Room');
  const [mood, setMood] = useState<Mood>('Any');
  const [like, setLike] = useState<Like>('Any');
  const [light, setLight] = useState<(typeof LIGHTS)[number]>('From photo');
  const [brand, setBrand] = useState('all');
  const [photo, setPhoto] = useState<{ uri: string; look: PhotoLook } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState<number | null>(null); // null = still choosing options
  const [saving, setSaving] = useState<MatchedShade[] | null>(null);

  useEffect(() => { loadBrandCatalogue().then(setAll); }, []);
  const ideas = useMemo(
    () => (photo ? suggestSchemes(photo.look, { room, mood, like, light: light === 'Bright' ? 'bright' : light === 'Dark' ? 'dark' : undefined }) : []),
    [photo, room, mood, like, light],
  );
  const schemes = useMemo(
    () => (page === null || !all.length ? [] : ideas.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((s) => ({ ...s, shades: matchScheme(s.colours, all, brand, room) }))),
    [ideas, page, all, brand, room],
  );
  const pages = Math.ceil(ideas.length / PER_PAGE);
  const ongoing = (sites.data ?? []).filter((s) => s.status === 'Ongoing');

  const pick = async (camera: boolean) => {
    setErr(null);
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { setErr('Allow the camera in Settings to take a photo.'); return; }
      const r = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      const asset = r.canceled ? null : r.assets[0];
      if (!asset) return;
      setBusy(true);
      // Two copies: one to show, and a tiny one that is enough to read the colours from.
      const shown = await (await ImageManipulator.manipulate(asset.uri).resize({ width: Math.min(asset.width || 1280, 1280) }).renderAsync())
        .saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
      const tiny = await (await ImageManipulator.manipulate(shown.uri).resize({ width: 96 }).renderAsync())
        .saveAsync({ compress: 0.9, format: SaveFormat.JPEG, base64: true });
      setPhoto({ uri: shown.uri, look: lookAtPhoto(tiny.base64 ?? '') });
    } catch { setErr("Couldn't open that photo. Try another one."); }
    finally { setBusy(false); }
  };

  const saveTo = (siteKey: string, name: string) => {
    const have = new Set(saved[siteKey] ?? []);
    // Ceiling and trim are often the same white: toggling it twice would take it off again.
    const fresh = [...new Set((saving ?? []).map((s) => s.shade.id))].filter((id) => !have.has(id));
    fresh.forEach((id) => toggle(siteKey, id));
    setSaving(null);
    toast.ok(fresh.length ? `Saved for ${name}` : `Already saved for ${name}`, { body: 'Find them in the shade book.' });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen stickyHeaderIndices={[0]}>
        <NavBar title="Colour ideas" />

        {photo ? <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityLabel="Chosen photo" /> : null}

        {page === null || !photo ? (
          <>
            <View style={styles.pad}>
              {!photo ? <AppText>Take a photo of the room or outside wall. You get colour schemes that suit it, matched to real paint shades.</AppText> : null}
              <View style={styles.row}>
                <Button title={photo ? 'Retake' : 'Take photo'} icon="camera" variant="secondary" style={styles.half} disabled={busy} onPress={() => pick(true)} />
                <Button title="Gallery" variant="secondary" style={styles.half} disabled={busy} onPress={() => pick(false)} />
              </View>
              <OptionRow label="Space" options={ROOMS} value={room} onChange={setRoom} />
              <OptionRow label="Mood" options={MOODS} value={mood} onChange={setMood} />
              <OptionRow label="Colour they like" options={LIKES} value={like} onChange={setLike} />
              <OptionRow label="Light in the space" options={LIGHTS} value={light} onChange={setLight} />
            </View>
            {err ? <Banner>{err}</Banner> : null}
            <View style={styles.pad}>
              <Button title={busy ? 'Reading the photo…' : 'Suggest colours'} icon="sparkle" loading={busy} disabled={!photo || busy} onPress={() => setPage(0)} />
              <AppText variant="caption">Works offline. The photo stays on this phone.</AppText>
            </View>
          </>
        ) : (
          <>
            <View style={styles.pad}>
              {photo.look.keep.length ? (
                <View style={styles.tones} accessible accessibilityLabel="Colours found in the photo">
                  <AppText variant="caption">Colours in the photo</AppText>
                  {photo.look.keep.map((t) => <View key={t.hex} style={[styles.tone, { backgroundColor: t.hex, borderColor: colors.line }]} />)}
                </View>
              ) : null}
              <AppText variant="caption">{[room, mood === 'Any' ? '' : mood, like === 'Any' ? '' : like].filter(Boolean).join(' · ')}</AppText>
            </View>
            <FilterChips label="Brand" value={brand} onChange={setBrand} options={BRANDS} />
            {schemes.map((s, i) => (
              <SchemeCard key={`${page}-${i}`} name={s.name} reason={s.reason} shades={s.shades}
                onSave={() => setSaving(s.shades)}
                onShare={() => { Share.share({ message: schemeText(s.name, room, s.shades) }).catch(() => {}); }} />
            ))}
            <Banner>Photos and screens change how colours look. Test a sample on the wall before ordering.</Banner>
            <View style={styles.pad}>
              <View style={styles.row}>
                <Button title="Change options" variant="secondary" style={styles.half} onPress={() => setPage(null)} />
                {pages > 1 ? <Button title={page + 1 < pages ? 'More ideas' : 'Back to first'} style={styles.half} onPress={() => setPage((page + 1) % pages)} /> : null}
              </View>
            </View>
          </>
        )}
      </Screen>

      <Sheet scroll visible={saving !== null} onClose={() => setSaving(null)} title="Save shades for">
        <ListGroup>
          <ListRow title="General" subtitle="Not tied to a site" chevron onPress={() => saveTo('any', 'General')} />
          {ongoing.map((s) => <ListRow key={s.id} title={s.site_name} chevron onPress={() => saveTo(s.id, s.site_name)} />)}
        </ListGroup>
      </Sheet>
    </View>
  );
}

function SchemeCard({ name, reason, shades, onSave, onShare }: {
  name: string; reason: string; shades: MatchedShade[]; onSave: () => void; onShare: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card padded style={{ gap: 12 }}>
      <View style={[styles.strip, { borderColor: colors.line }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {shades.map((s) => <View key={s.part} style={{ flex: s.part === 'main' ? 3 : 1, backgroundColor: s.shade.hex }} />)}
      </View>
      <View style={{ gap: 4 }}>
        <AppText variant="title3" accessibilityRole="header">{name}</AppText>
        {reason ? <AppText variant="caption">{reason}</AppText> : null}
      </View>
      {shades.map((s) => (
        <Pressable key={s.part} accessibilityRole="button" accessibilityHint="Opens it in the shade book"
          accessibilityLabel={`${s.label}: ${s.shade.brand} ${s.shade.name} ${s.shade.code}`}
          onPress={() => router.push({ pathname: '/more/shades', params: { q: `${s.shade.code} ${s.shade.name}`.trim() } })} style={styles.shade}>
          <View style={[styles.swatch, { backgroundColor: s.shade.hex, borderColor: colors.line }]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="caption">{s.label}</AppText>
            <AppText numberOfLines={1} style={{ fontSize: 15, fontFamily: font.medium }}>{s.shade.name}</AppText>
            <AppText variant="caption" numberOfLines={1}>{[s.shade.brand, s.shade.code].filter(Boolean).join(' · ')}</AppText>
          </View>
          {/* Only worth saying when the brand has nothing really close to the suggested colour. */}
          {s.deltaE >= 5 ? <AppText variant="caption">{describeMatch(s.deltaE)}</AppText> : null}
        </Pressable>
      ))}
      <View style={styles.row}>
        <Button title="Save shades" style={styles.half} onPress={onSave} />
        <Button title="Share" icon="share" variant="secondary" style={styles.half} onPress={onShare} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, gap: 14 },
  row: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
  tones: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tone: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
  photo: { marginHorizontal: 16, aspectRatio: 4 / 3, borderRadius: radius.card },
  strip: { flexDirection: 'row', height: 72, borderRadius: radius.control, borderWidth: 1, overflow: 'hidden' },
  shade: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  swatch: { width: 44, height: 44, borderRadius: radius.control, borderWidth: 1 },
});
