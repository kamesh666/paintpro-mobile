import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { currentFix, gpsAvailable } from './gps';
import { fmtCoords, isShortMapsLink, mapsLink, parseLocation, resolveShortLink, type LatLng } from './location';

export type SiteLocation = LatLng & { accuracy: number | null };

/**
 * Where the site is, exactly: "Use my current location" while standing at the site, or paste the
 * Google Maps link the client sent. Shows the saved point with a "Check on map" link.
 */
export function SiteLocationField({ value, onChange, disabledReason }: {
  value: SiteLocation | null; onChange: (v: SiteLocation | null) => void; disabledReason?: string | null;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState<'gps' | 'link' | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (disabledReason) {
    return (
      <View style={{ gap: 6 }}>
        <AppText variant="label">Exact location</AppText>
        <AppText variant="caption">{disabledReason}</AppText>
      </View>
    );
  }

  const useGps = async () => {
    setError(null); setBusy('gps');
    try { const f = await currentFix(); onChange({ lat: f.lat, lng: f.lng, accuracy: f.accuracy }); setLink(''); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  };
  const fromLink = async (text: string) => {
    setLink(text); setError(null);
    const t = text.trim();
    if (!t) return;
    const p = parseLocation(t);
    if (p) { onChange({ ...p, accuracy: null }); return; }
    if (isShortMapsLink(t)) {
      setBusy('link');
      try {
        const r = await resolveShortLink(t);
        if (r) onChange({ ...r, accuracy: null }); else setError('Couldn’t find a point in that link. Open it in Google Maps, tap the pin, then Share → Copy link.');
      } catch { setError('Couldn’t open that link. It needs internet once.'); }
      finally { setBusy(null); }
      return;
    }
    setError('Paste a Google Maps link, or numbers like 11.0168, 76.9558.');
  };

  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label">Exact location</AppText>
      {value ? (
        <View style={[styles.card, { backgroundColor: colors.chipAccBg }]}>
          <Icon name="pin" size={20} color={colors.acc} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontFamily: font.semibold, fontSize: 15 }} numeric>{fmtCoords(value)}</AppText>
            <AppText variant="caption">{value.accuracy != null ? `From GPS · accurate to about ${Math.round(value.accuracy)} m` : 'From a Maps link'}</AppText>
          </View>
          <Pressable accessibilityRole="link" accessibilityLabel="Check the location on Google Maps" hitSlop={8} onPress={() => Linking.openURL(mapsLink(value))}>
            <AppText tone="acc" style={{ fontFamily: font.semibold }}>Check</AppText>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove the location" hitSlop={8} onPress={() => { onChange(null); setLink(''); }}>
            <AppText tone="bad" style={{ fontFamily: font.semibold }}>Clear</AppText>
          </Pressable>
        </View>
      ) : null}
      {gpsAvailable ? (
        <Button title={busy === 'gps' ? 'Getting GPS…' : value ? 'Use my current location instead' : 'Use my current location'} icon="locate"
          variant="secondary" loading={busy === 'gps'} onPress={useGps} accessibilityHint="Saves where you are standing as the site location" />
      ) : <AppText variant="caption">Install the latest version of the app to use GPS. You can still paste a Maps link.</AppText>}
      <Field label="Or paste a Google Maps link" value={link} onChangeText={fromLink} autoCapitalize="none" autoCorrect={false}
        placeholder="https://maps.app.goo.gl/…" error={error} hint={busy === 'link' ? 'Opening the link…' : value && value.accuracy != null && value.accuracy > 50 ? 'GPS was rough. Try again in the open, or paste the client’s Maps link.' : 'From WhatsApp: tap the shared location → Share → Copy link.'} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.control },
});
