/**
 * Tabs set to `href: null` (Crew for owners, Pay for supervisors, Notifications).
 * expo-router 58.0 marked them `hidden: true`; 58.1 sets `tabBarItemStyle: { display: 'none' }`
 * and a `tabBarButton` that renders nothing. The custom tab bar has to check for both.
 */
export function isHiddenTab(options: object): boolean {
  const o = options as { hidden?: boolean; tabBarItemStyle?: unknown };
  if (o.hidden === true) return true;
  const styles = ([] as unknown[]).concat(o.tabBarItemStyle ?? []).flat(Infinity) as ({ display?: string } | null | false)[];
  return styles.some((st) => !!st && st.display === 'none');
}
