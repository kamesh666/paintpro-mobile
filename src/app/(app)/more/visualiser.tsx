import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image as RNImage, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Canvas, Fill, Image as SkImage, ImageFormat, ImageShader, Shader, Skia, useCanvasRef, useImage, type SkImage as SkImageT } from '@shopify/react-native-skia';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { NavBar, Banner } from '@/components/Chrome';
import { SearchField } from '@/components/Controls';
import { ListGroup, ListRow } from '@/components/Surfaces';
import { useSites } from '@/data/repositories/sitesRepo';
import { useAddPhoto, useServerFeatures } from '@/data/repositories/siteRepos';
import { useWorkspace } from '@/auth/AuthProvider';
import { can } from '@/auth/permissions';
import { ROOMS, RECOLOUR_SKSL, paintList, paintUniform, surfaceAt, type PaintChoice, type Painted, type Room } from '@/features/visualiser/logic';
import { roomImages } from '@/features/visualiser/roomAssets';
import { renderShareCard, withTimeout } from '@/features/visualiser/shareCard';
import { loadBrandCatalogue, searchCatalogue, type BrandColour } from '@shared/services/brandColourCatalogue';

const effect = Skia.RuntimeEffect.Make(RECOLOUR_SKSL);

/** Quick swatches from the design's visualiser artboard. */
const QUICK: PaintChoice[] = [
  { hex: '#F0E6D2', name: 'Daybreak', brand: 'Asian Paints', code: '0942' },
  { hex: '#728D6D', name: 'Darjeeling Green-N', brand: 'Asian Paints', code: 'K151' },
  { hex: '#E8DCC4', name: 'Ivory' }, { hex: '#C9D6DF', name: 'Mist blue' }, { hex: '#D9B99B', name: 'Sandstone' },
  { hex: '#B56B4F', name: 'Terracotta' }, { hex: '#5B6E7E', name: 'Slate' }, { hex: '#FFFFFF', name: 'Brilliant white' },
];

/** Colour visualiser — native Skia port of the web's recolour engine, on the bundled sample rooms. */
export default function Visualiser() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ hex?: string; name?: string }>();
  const [room, setRoom] = useState<Room>(ROOMS[0]);
  const [painted, setPainted] = useState<Painted>({});
  const [active, setActive] = useState(room.surfaces[0]?.id ?? '');
  const [before, setBefore] = useState(false);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const ws = useWorkspace();
  const canvas = useCanvasRef();
  const photo = useImage(roomImages[`${room.id}/${room.base}`]);

  const w = width - 32;
  const h = Math.round((w * room.height) / room.width);

  // Arriving from the shade book: paint the first surface with that shade.
  useEffect(() => {
    if (params.hex) setPainted((p) => ({ ...p, [room.surfaces[0].id]: { hex: params.hex!, name: params.name ?? params.hex! } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.hex]);

  const pickRoom = (r: Room) => { setRoom(r); setPainted({}); setActive(r.surfaces[0]?.id ?? ''); setNote(null); };
  const paint = (c: PaintChoice) => { setPainted((p) => ({ ...p, [active]: c })); setNote(null); };
  const activeSurface = room.surfaces.find((s) => s.id === active);

  const writeJpeg = (bytes: Uint8Array, name: string) => {
    const file = new File(Paths.cache, `${name}-${room.id}-${Date.now()}.jpg`);
    file.create();
    file.write(bytes);
    return file.uri;
  };
  /** Just the on-screen picture: the fallback if the full card can't be made. */
  const plainPicture = async () => {
    const img = await canvas.current?.makeImageSnapshotAsync();
    if (!img) throw new Error('Could not capture the picture.');
    return writeJpeg(img.encodeToBytes(ImageFormat.JPEG, 90), 'visualiser');
  };
  // The client-ready picture: business header, painted room, colours used (brand, name, code, hex).
  // Never hangs: if the card fails or takes too long, the plain picture is used and the reason shown.
  const snapshot = async () => {
    try {
      const bytes = await withTimeout(renderShareCard(room, painted, {
        name: ws.profile?.business_name || ws.org?.name || ws.displayName,
        services: ws.profile?.trade_specialization, tagline: ws.profile?.tagline,
        phone: ws.org?.phone_number || ws.profile?.phone_number, address: ws.org?.address || ws.profile?.address,
        logoUrl: ws.profile?.logo_url,
      }, new Date(), photo), 25000, 'making the colour plan');
      return writeJpeg(bytes, 'colour-plan');
    } catch (e) {
      setNote(`Shared the plain picture: the colour plan couldn't be made (${(e as Error).message})`);
      return plainPicture();
    }
  };
  const share = async () => {
    if (!Object.keys(painted).length) { setNote('Paint at least one wall to share the colour plan.'); return; }
    setSharing(true);
    try { const uri = await snapshot(); await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: `Colour plan · ${room.name}` }); }
    catch (e) { setNote((e as Error).message); }
    finally { setSharing(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <NavBar title="Colour visualiser" right={
        <Pressable onPress={share} disabled={sharing} accessibilityRole="button" accessibilityLabel="Share colour plan" style={{ minHeight: 44, justifyContent: 'center' }}>
          <AppText tone={sharing ? 'ink3' : 'acc'} style={{ fontFamily: font.semibold }}>{sharing ? 'Making…' : 'Share'}</AppText>
        </Pressable>} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <FlatList horizontal data={ROOMS} keyExtractor={(r) => r.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}
          renderItem={({ item: r }) => (
            <Pressable onPress={() => pickRoom(r)} accessibilityRole="button" accessibilityState={{ selected: r.id === room.id }} accessibilityLabel={r.name}>
              <RNImage source={roomImages[`${r.id}/${r.thumb}`]} style={[styles.thumb, { borderColor: r.id === room.id ? colors.acc : colors.line }]} />
              <AppText variant="caption" numberOfLines={1} style={{ width: 96 }}>{r.name}</AppText>
            </Pressable>
          )} />

        <Pressable
          onPress={(e) => { const s = surfaceAt(room, e.nativeEvent.locationX / w, e.nativeEvent.locationY / h); if (s) setActive(s.id); }}
          onLongPress={() => setBefore(true)} onPressOut={() => setBefore(false)} delayLongPress={250}
          accessibilityRole="image" accessibilityLabel={`${room.name}. Tap a wall to choose it. Press and hold to see the original.`}>
          <Canvas ref={canvas} style={{ width: w, height: h, borderRadius: radius.card, overflow: 'hidden' }}>
            {photo ? <SkImage image={photo} x={0} y={0} width={w} height={h} fit="fill" /> : null}
            {photo && effect && !before ? room.surfaces.map((s) => painted[s.id]
              ? <Layer key={`${room.id}-${s.id}`} photo={photo} maskSource={roomImages[`${room.id}/${s.mask}`]} w={w} h={h} hex={painted[s.id].hex} ref0={s.ref} />
              : null) : null}
          </Canvas>
        </Pressable>
        <AppText variant="caption" style={{ textAlign: 'center' }}>{before ? 'Original' : 'Tap a wall · hold to compare with the original'}</AppText>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {room.surfaces.map((s) => {
            const on = s.id === active;
            return (
              <Pressable key={s.id} onPress={() => setActive(s.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[styles.chip, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.accWash : colors.surface }]}>
                <View style={[styles.dot, { backgroundColor: painted[s.id]?.hex ?? 'transparent', borderColor: colors.line }]} />
                <AppText style={{ fontSize: 13, fontFamily: on ? font.semibold : font.regular }}>{s.name}</AppText>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 8 }}>
          <AppText variant="label">Paint {activeSurface?.name.toLowerCase() ?? 'surface'}</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {QUICK.map((c) => (
              <Pressable key={c.hex} onPress={() => paint(c)} accessibilityRole="button" accessibilityLabel={c.name}
                style={[styles.sw, { backgroundColor: c.hex, borderColor: painted[active]?.hex === c.hex ? colors.acc : colors.line, borderWidth: painted[active]?.hex === c.hex ? 3 : 1 }]} />
            ))}
            <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Choose from the shade book"
              style={[styles.sw, { borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }]}>
              <AppText style={{ fontSize: 20, color: colors.ink3 }}>+</AppText>
            </Pressable>
          </View>
          {painted[active] ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <AppText variant="caption">{[painted[active].brand, painted[active].name, painted[active].code].filter(Boolean).join(' · ')}</AppText>
              <Pressable onPress={() => setPainted(({ [active]: _, ...rest }) => rest)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                <AppText variant="caption" tone="acc">Clear</AppText>
              </Pressable>
            </View>
          ) : null}
        </View>

        {room.schemes?.length ? (
          <View style={{ gap: 8 }}>
            <AppText variant="label">Ready schemes</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {room.schemes.map((sc) => (
                <Button key={sc.name} title={sc.name} variant="secondary" onPress={() => setPainted({ ...sc.colours })} />
              ))}
            </View>
          </View>
        ) : null}

        {note ? <Banner>{note}</Banner> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Reset" variant="secondary" onPress={() => setPainted({})} style={{ flex: 1 }} />
          <Button title="Save to site" style={{ flex: 1 }} disabled={!Object.keys(painted).length} onPress={() => setSaving(true)} />
        </View>
      </ScrollView>

      <ShadePicker visible={picking} onClose={() => setPicking(false)} onPick={(c) => { paint({ hex: c.hex, name: c.name, brand: c.brand, code: c.code }); setPicking(false); }} />
      <SaveSheet visible={saving} onClose={() => setSaving(false)} snapshot={snapshot}
        caption={`Colour plan · ${room.name}: ${paintList(room, painted).join('; ')}`} onDone={setNote} />
    </View>
  );
}

function Layer({ photo, maskSource, w, h, hex, ref0 }: { photo: SkImageT; maskSource: number; w: number; h: number; hex: string; ref0: number }) {
  const mask = useImage(maskSource);
  const uniforms = useMemo(() => ({ paint: paintUniform(hex), ref: ref0 }), [hex, ref0]);
  if (!mask || !effect) return null;
  const rect = { x: 0, y: 0, width: w, height: h };
  return (
    <Fill>
      <Shader source={effect} uniforms={uniforms}>
        <ImageShader image={photo} fit="fill" rect={rect} />
        <ImageShader image={mask} fit="fill" rect={rect} />
      </Shader>
    </Fill>
  );
}

function ShadePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (c: BrandColour) => void }) {
  const { colors } = useTheme();
  const [all, setAll] = useState<BrandColour[]>([]);
  const [q, setQ] = useState('');
  useEffect(() => { if (visible && !all.length) loadBrandCatalogue().then(setAll); }, [visible, all.length]);
  const items = useMemo(() => (q.trim() ? searchCatalogue(all, { query: q }).items.slice(0, 40) : []), [all, q]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Choose a shade">
      <SearchField value={q} onChange={setQ} placeholder="Name, code or #hex" />
      {!q.trim() ? <AppText variant="caption">Search 10,500 shades from 7 brands.</AppText> : null}
      <View style={{ maxHeight: 360 }}>
        <ScrollView>
          {items.map((c) => (
            <Pressable key={c.id} onPress={() => onPick(c)} accessibilityRole="button" style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48 }}>
              <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: c.hex, borderWidth: 1, borderColor: colors.line }} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontSize: 14, fontFamily: font.medium }}>{c.name}</AppText>
                <AppText variant="caption">{c.brand} · {c.code}</AppText>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Sheet>
  );
}

function SaveSheet({ visible, onClose, snapshot, caption, onDone }: {
  visible: boolean; onClose: () => void; snapshot: () => Promise<string>; caption: string; onDone: (msg: string) => void;
}) {
  const ws = useWorkspace();
  const sites = useSites();
  const features = useServerFeatures();
  const add = useAddPhoto();
  const ready = features.data?.storage && features.data?.photoColumns;
  const ongoing = (sites.data ?? []).filter((s) => s.status === 'Ongoing');
  const allowed = can(ws.role, 'field.add');
  const save = async (siteId: string, name: string) => {
    try {
      const uri = await snapshot();
      const r = await add.mutateAsync({ site_id: siteId, uri, stage_category: 'Before', caption });
      onDone(r.offline ? `Saved to ${name}. It uploads when you're online.` : `Saved to ${name} photos.`);
    } catch (e) { onDone((e as Error).message); }
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Save to a site">
      {!allowed ? <Banner>Your role can't add site photos.</Banner>
        : !ready ? <Banner>Site photos turn on after the photo storage update is applied to the database. You can still share the picture.</Banner>
        : ongoing.length === 0 ? <AppText variant="caption">No ongoing sites.</AppText>
        : <ListGroup>{ongoing.map((s) => <ListRow key={s.id} title={s.site_name} chevron onPress={() => save(s.id, s.site_name)} />)}</ListGroup>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 96, height: 64, borderRadius: 8, borderWidth: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 40, borderRadius: 20, borderWidth: 1 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  sw: { width: 44, height: 44, borderRadius: 22 },
});
