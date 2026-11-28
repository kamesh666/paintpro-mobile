import { Pressable, StyleSheet, View } from 'react-native';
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

/** Bottom tab bar from the canvas: pill behind the active icon, 11 px labels. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        // expo-router turns href: null into `hidden: true`.
        const hidden = (options as { hidden?: boolean }).hidden === true;
        if (hidden) return null;
        const focused = state.index === index;
        const name = route.name.split('/')[0];
        const label = typeof options.title === 'string' ? options.title : name;
        const tint = focused ? colors.accInk : colors.ink3;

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
            <View style={[styles.pill, focused && { backgroundColor: colors.accWash }]}>
              <Icon name={icons[name] ?? 'more'} color={tint} />
            </View>
            <AppText variant="small" maxFontSizeMultiplier={1.2}
              style={{ fontSize: 11, lineHeight: 14, color: tint, fontFamily: focused ? font.semibold : font.medium }}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 6, paddingHorizontal: 4, borderTopWidth: 1 },
  item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
