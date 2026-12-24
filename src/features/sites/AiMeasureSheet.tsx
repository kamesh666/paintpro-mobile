import { useState } from 'react';
import { Image, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSync } from '@/data/SyncProvider';
import { newId } from '@/data/ids';
import type { MeasurementCategory } from '@shared/types';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Sheet } from '@/components/Sheet';
import { Banner } from '@/components/Chrome';
import { FilterChips } from '@/components/Controls';
import { font } from '@/theme/tokens';
import { aiToCategories, measureFromPhoto, type AiEstimate } from './aiEstimate';

const ROOMS = ['Living Room', 'Bedroom', 'Kitchen', 'Hall', 'Exterior', 'Compound Wall'] as const;
const TIERS = ['Economy Emulsion', 'Premium Emulsion', 'Luxury Emulsion'] as const;

/** "Measure from photo": the web's AI estimator, through the ai-estimate-measurements Edge Function. */
export function AiMeasureSheet({ visible, onClose, onAdd }: { visible: boolean; onClose: () => void; onAdd: (c: MeasurementCategory[]) => void }) {
  const { online } = useSync();
  const [room, setRoom] = useState<(typeof ROOMS)[number]>('Living Room');
  const [tier, setTier] = useState<(typeof TIERS)[number]>('Premium Emulsion');
  const [height, setHeight] = useState('10');
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<AiEstimate | null>(null);

  const pick = async (camera: boolean) => {
    setErr(null); setResult(null);
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { setErr('Allow the camera in Settings to take a photo.'); return; }
    const r = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (r.canceled || !r.assets[0]) return;
    // 1280 px is plenty for the model and keeps the upload small on mobile data.
    const ref = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1280 }).renderAsync();
    const out = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
    setPhoto({ uri: out.uri, base64: out.base64 ?? '' });
  };

  const run = async () => {
    if (!photo) return;
    setBusy(true); setErr(null);
    try { setResult(await measureFromPhoto({ base64: photo.base64, roomType: room, height: Number(height) || 10, qualityTier: tier })); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  const close = () => { setPhoto(null); setResult(null); setErr(null); onClose(); };
  const cats = result ? aiToCategories(result, newId, room) : [];
  const net = cats.reduce((a, c) => a + c.total_sqft, 0);

  return (
    <Sheet scroll visible={visible} onClose={close} title="Measure from photo">
      {!online ? <Banner>Needs internet.</Banner> : null}
      {!result ? (
        <>
          <FilterChips label="Room" value={room} onChange={setRoom} options={ROOMS.map((r) => ({ value: r, label: r }))} />
          <FilterChips label="Paint" value={tier} onChange={setTier} options={TIERS.map((t) => ({ value: t, label: t.replace(' Emulsion', '') }))} />
          <Field label="Ceiling height (ft)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
          {photo ? <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }} accessibilityLabel="Chosen photo" /> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Take photo" icon="camera" variant="secondary" style={{ flex: 1 }} onPress={() => pick(true)} />
            <Button title="Gallery" variant="secondary" style={{ flex: 1 }} onPress={() => pick(false)} />
          </View>
          {err ? <Banner>{err}</Banner> : null}
          <Button title={busy ? 'Measuring…' : 'Measure'} loading={busy} disabled={!photo || !online || busy} onPress={run} />
          <AppText variant="caption">The photo is sent to the AI service to estimate sizes. Always check measurements on site before quoting.</AppText>
        </>
      ) : (
        <>
          <AppText style={{ fontFamily: font.semibold, fontSize: 22 }}>{Math.round(net).toLocaleString('en-IN')} sq ft</AppText>
          {result.surfaceCondition?.condition ? <AppText variant="caption">Surface: {result.surfaceCondition.condition}</AppText> : null}
          {cats.map((c) => (
            <View key={c.id} style={{ gap: 2 }}>
              <AppText style={{ fontFamily: font.medium }}>{c.name}</AppText>
              <AppText variant="caption">{c.items.length} area{c.items.length === 1 ? '' : 's'} · {Math.round(c.total_sqft)} sq ft · ₹{c.rate_per_sqft}/sq ft</AppText>
            </View>
          ))}
          {result.surfaceCondition?.recommendedPrepSteps?.length ? (
            <AppText variant="caption">Prep: {result.surfaceCondition.recommendedPrepSteps.slice(0, 4).join(' · ')}</AppText>
          ) : null}
          {result.summary?.aiAnalysisNotes ? <AppText variant="caption">{result.summary.aiAnalysisNotes}</AppText> : null}
          {cats.length === 0 ? <Banner>The AI didn't find areas to paint. Try another photo.</Banner> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Try again" variant="secondary" style={{ flex: 1 }} onPress={() => setResult(null)} />
            <Button title="Add to estimate" style={{ flex: 1 }} disabled={!cats.length} onPress={() => { onAdd(cats); close(); }} />
          </View>
        </>
      )}
    </Sheet>
  );
}
