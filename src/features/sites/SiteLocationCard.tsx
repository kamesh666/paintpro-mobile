import { Linking, Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useRole } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/Surfaces';
import { useToast } from '@/components/Toast';
import { directionsLink, shareMessage, siteLatLng, whatsappLink } from './location';
import type { SiteRow } from './logic';

/** On the project's Overview: where the site is, Directions, and sending the pin to painters. */
export function SiteLocationCard({ site }: { site: SiteRow }) {
  const { colors } = useTheme();
  const { can } = useRole();
  const toast = useToast();
  const p = siteLatLng(site);

  if (!p) {
    if (!can('sites.manage')) return null;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Add the exact site location"
        onPress={() => router.push({ pathname: '/sites/edit', params: { id: site.id } })}
        style={({ pressed }) => [styles.add, { borderColor: colors.line2, opacity: pressed ? 0.7 : 1 }]}>
        <Icon name="pin" size={20} color={colors.acc} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontFamily: font.semibold, fontSize: 15 }} tone="acc">Add exact location</AppText>
          <AppText variant="caption">So painters can find the site and you can send them the pin.</AppText>
        </View>
        <Icon name="chevronRight" size={16} color={colors.ink3} />
      </Pressable>
    );
  }

  const text = shareMessage(site, p);
  const open = (url: string, what: string) => Linking.openURL(url).catch(() => toast.error(`Couldn’t open ${what}`));
  return (
    <Card>
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={[styles.pin, { backgroundColor: colors.chipAccBg }]}><Icon name="pin" size={20} color={colors.acc} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText style={{ fontFamily: font.semibold, fontSize: 15 }} numberOfLines={2}>{site.address || 'Site location'}</AppText>
            <AppText variant="caption">Exact pin saved{site.location_accuracy_m != null ? ` · GPS ±${Math.round(site.location_accuracy_m)} m` : ''}</AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Directions" icon="navigate" variant="secondary" compact style={{ flex: 1 }} onPress={() => open(directionsLink(p), 'Maps')} />
          <Button title="WhatsApp" icon="share" compact style={{ flex: 1.2 }} accessibilityHint="Sends the site name, address and map pin, to pick a painter or group"
            onPress={() => open(whatsappLink(text), 'WhatsApp')} />
          <Pressable accessibilityRole="button" accessibilityLabel="Share the location with another app" hitSlop={6}
            onPress={() => Share.share({ message: text }).catch(() => {})}
            style={({ pressed }) => [styles.more, { backgroundColor: colors.wash2, opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="more" size={18} color={colors.ink} />
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  add: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed' },
  pin: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  more: { width: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
