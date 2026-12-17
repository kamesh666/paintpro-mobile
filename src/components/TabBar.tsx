import { Pressable, StyleSheet, View } from 'react-native';
import { useSegments } from 'expo-router';
import { hidesTabBar, isHiddenTab } from './tabHidden';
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

/** Bottom tab bar from the Mobile app artboards: translucent ground, hairline top, blue active tab, 11 px labels. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  // Inside a project the page has its own action bar (like a shopping app's cart tray).
  if (hidesTabBar(segments)) return null;

  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.glass, borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        if (isHiddenTab(options)) return null;
        const focused = state.index === index;
        const name = route.name.split('/')[0];
        const label = typeof options.title === 'string' ? options.title : name;
        const tint = focused ? colors.acc : colors.ink3;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={styles.item}
          >
            <Icon name={icons[name] ?? 'more'} size={24} color={tint} strokeWidth={focused ? 2.2 : 1.8} />
            <AppText variant="small" maxFontSizeMultiplier={1.2}
              style={{ fontSize: 11, lineHeight: 14, color: tint, fontFamily: font.semibold }}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 8, paddingHorizontal: 6, borderTopWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
});
