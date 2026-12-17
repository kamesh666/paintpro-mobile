import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format, isToday, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { useAddPhoto, useServerFeatures, useSignedUrls, useSiteLedger, useUpdateRow } from '@/data/repositories/siteRepos';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { FilterChips, OptionRow } from '@/components/Controls';
import { ActionBar, Banner, Screen } from '@/components/Chrome';
import { EmptyState, SectionTitle } from '@/components/Surfaces';
import type { PhotoRow, SiteRow } from '../logic';
import { ListSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

type Stage = 'Before' | 'During' | 'After';
const STAGES = ['Before', 'During', 'After'] as const;

/** Photos — the "Site photos" artboard: day groups, Before / During / After, stars. */
export function PhotosTab({ site }: { site: SiteRow }) {
  const toast = useToast();
  const { colors } = useTheme();
  const { can } = useRole();
  const { width } = useWindowDimensions();
  const features = useServerFeatures();
  const ledger = useSiteLedger();
  const star = useUpdateRow('site_photos');
  const [filter, setFilter] = useState<'all' | Stage | 'starred'>('all');
  const [viewing, setViewing] = useState<PhotoRow | null>(null);
  const [captured, setCaptured] = useState<string | null>(null);

  const ready = features.data?.photoColumns && features.data?.storage;
  const all = useMemo(() => (ledger.data?.photos ?? []).filter((p) => p.site_id === site.id)
    .sort((a, b) => b.taken_at.localeCompare(a.taken_at)), [ledger.data, site.id]);
  const shown = all.filter((p) => filter === 'all' ? true : filter === 'starred' ? p.is_starred : p.stage_category === filter);
  const url = useSignedUrls('site-photos', shown.map((p) => p.photo_url));
  const count = (s: Stage) => all.filter((p) => p.stage_category === s).length;

  const groups = useMemo(() => {
    const m = new Map<string, PhotoRow[]>();
    for (const p of shown) {
      const d = p.taken_at.slice(0, 10);
      m.set(d, [...(m.get(d) ?? []), p]);
    }
    return [...m.entries()];
  }, [shown]);

  const tile = (width - 32 - 8) / 3;

  const capture = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast.error('Camera not allowed', 'Allow camera access in your phone settings to take site photos.');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!r.canceled && r.assets[0]) setCaptured(r.assets[0].uri);
  };

  if (features.isPending) return <View style={{ paddingTop: 12 }}><ListSkeleton figures={2} /></View>;

  return (
    <View style={{ flex: 1 }}>
      <Screen contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 24 }}>
        {!ready ? (
          <Banner>
            Site photos need the database update (migrations 2 and 3 in supabase/migrations: photo columns, private buckets, storage rules). Until then photos can't be saved.
          </Banner>
        ) : null}
        <FilterChips label="Filter photos" value={filter} onChange={setFilter} options={[
          { value: 'all', label: `All ${all.length}` },
          ...STAGES.map((s) => ({ value: s, label: `${s} ${count(s)}` })),
          { value: 'starred', label: 'Starred' },
        ]} />
        {shown.length === 0 ? <EmptyState title="No photos yet" body={ready ? 'Tap the camera to add Before, During and After photos.' : undefined} /> : groups.map(([day, items]) => (
          <View key={day} style={{ gap: 8 }}>
            <SectionTitle title={`${isToday(parseISO(day)) ? 'Today' : format(parseISO(day), 'EEEE')} · ${format(parseISO(day), 'd MMM')}`} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 16 }}>
              {items.map((p) => {
                const src = url(p.photo_url);
                return (
                  <Pressable key={p.id} onPress={() => setViewing(p)} accessibilityRole="imagebutton"
                    accessibilityLabel={`${p.stage_category ?? 'Photo'}${p.caption ? `, ${p.caption}` : ''}${p.is_starred ? ', starred' : ''}`}
                    style={{ width: tile, height: tile, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.wash3 }}>
                    {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
                    {p.is_starred ? <View style={{ position: 'absolute', top: 6, right: 6 }}><Icon name="star" size={16} color="#FFFFFF" strokeWidth={2} /></View> : null}
                    <View style={styles.label}>
                      <AppText numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#FFFFFF' }}>{p.caption || p.stage_category}</AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </Screen>
      {can('field.add') && ready ? <ActionBar><Button title="Take photo" icon="camera" style={{ flex: 1 }} onPress={capture} /></ActionBar> : null}

      <CaptureSheet site={site} uri={captured} onClose={() => setCaptured(null)} />

      <Viewer photo={viewing} src={viewing ? url(viewing.photo_url) : null} onClose={() => setViewing(null)}
        onStar={ready && viewing ? () => {
          star.mutate({ id: viewing.id, is_starred: !viewing.is_starred });
          setViewing({ ...viewing, is_starred: !viewing.is_starred });
        } : undefined} />
    </View>
  );
}

function CaptureSheet({ site, uri, onClose }: { site: SiteRow; uri: string | null; onClose: () => void }) {
  const toast = useToast();
  const add = useAddPhoto();
  const [stage, setStage] = useState<Stage>('During');
  const [caption, setCaption] = useState('');
  const save = () => {
    if (!uri) return;
    add.mutate({ site_id: site.id, uri, stage_category: stage, caption }, {
      onSuccess: () => { setCaption(''); onClose(); },
      onError: (e) => toast.error("Couldn't save the photo", (e as Error).message),
    });
  };
  return (
    <Sheet visible={!!uri} onClose={onClose} title="Save photo">
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: 220, borderRadius: 8 }} contentFit="cover" accessibilityLabel="Photo preview" /> : null}
      <OptionRow label="Stage" options={STAGES} value={stage} onChange={setStage} />
      <Field label="Where / caption" value={caption} onChangeText={setCaption} placeholder="e.g. Hall, putty 2nd coat" />
      <Button title="Save photo" onPress={save} loading={add.isPending} full />
    </Sheet>
  );
}

function Viewer({ photo, src, onClose, onStar }: { photo: PhotoRow | null; src: string | null; onClose: () => void; onStar?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!photo} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {src ? <Image source={{ uri: src }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={photo?.caption ?? 'Site photo'} /> : null}
        <View style={[styles.viewerBar, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.viewerBtn}>
            <Icon name="back" color="#FFFFFF" strokeWidth={2} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {onStar ? (
            <Pressable onPress={onStar} accessibilityRole="button" accessibilityLabel={photo?.is_starred ? 'Remove star' : 'Star'} style={styles.viewerBtn}>
              <Icon name="star" color={photo?.is_starred ? '#E2A94F' : '#FFFFFF'} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>
        {photo ? (
          <View style={{ padding: 16, paddingBottom: insets.bottom + 16 }}>
            <AppText style={{ color: '#FFFFFF', fontWeight: '600' }}>{photo.caption || photo.stage_category}</AppText>
            <AppText style={{ color: '#B4C0D0', fontSize: 13 }}>{photo.stage_category} · {format(parseISO(photo.taken_at), 'd MMM yyyy, h:mm a')}</AppText>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 4, backgroundColor: 'rgba(20,32,51,0.55)' },
  viewerBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', paddingHorizontal: 8 },
  viewerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
