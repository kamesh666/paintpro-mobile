import { Pressable, StyleSheet, View } from 'react-native';
import { router, useSegments } from 'expo-router';
import { hidesTabBar, isHiddenTab, opensOwnList } from './tabHidden';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

const icons: Record<string, IconName> = {
  today: 'today',
  attendance: 'attendance',
  sites: 'sites',
  pay: 'pay',
  crew: 'crew',
  more: 'more',
};

/** Floating bottom bar from the Airtel-style redesign: rounded grey bar, the active tab in a raised white capsule, 11 px labels. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  // Inside a project the page has its own action bar (like a shopping app's cart tray).
  if (hidesTabBar(segments)) return null;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.canvas, paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.tile, boxShadow: '0px 6px 20px rgba(0,0,0,0.08)' }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          if (isHiddenTab(options)) return null;
          const focused = state.index === index;
          const name = route.name.split('/')[0];
          const label = typeof options.title === 'string' ? options.title : name;
          const tint = focused ? colors.acc : colors.ink2;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (event.defaultPrevented) return;
                // More opens its menu and Projects its list, not the tool or project left open there.
                // dismissTo also works for a page opened from Today, with no menu or list under it to go back to.
                const stack = (route as { state?: { index?: number; routes: { name: string }[] } }).state;
                const top = stack?.routes[stack.index ?? stack.routes.length - 1]?.name;
                if (opensOwnList(name, top)) router.dismissTo(name === 'more' ? '/more' : '/sites');
                else if (!focused) navigateToTab(route.key);
              }}
              style={[styles.item, focused && { backgroundColor: colors.surface, boxShadow: '0px 2px 8px rgba(0,0,0,0.10)' }]}
            >
              <Icon name={icons[name] ?? 'more'} size={22} color={tint} strokeWidth={focused ? 2.2 : 1.9} />
              <AppText variant="small" maxFontSizeMultiplier={1.2} numberOfLines={1}
                style={{ fontSize: 11, lineHeight: 14, color: tint, fontFamily: focused ? font.bold : font.semibold }}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', height: 66, borderRadius: 26, paddingHorizontal: 6 },
  item: { flex: 1, height: 54, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 3 },
});
