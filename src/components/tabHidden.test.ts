import { hidesTabBar, isHiddenTab } from './tabHidden';

describe('tab bar hidden routes', () => {
  it('hides tabs marked either way expo-router does it, and shows the rest', () => {
    expect(isHiddenTab({ hidden: true })).toBe(true); // expo-router 58.0
    expect(isHiddenTab({ tabBarItemStyle: { display: 'none' }, tabBarButton: () => null })).toBe(true); // 58.1
    expect(isHiddenTab({ title: 'Today' })).toBe(false);
    expect(isHiddenTab({ tabBarItemStyle: { paddingTop: 4 } })).toBe(false);
    expect(isHiddenTab({ tabBarItemStyle: [{ paddingTop: 4 }, { display: 'none' }] })).toBe(true);
  });
  it('hides the tab bar only on a project page', () => {
    expect(hidesTabBar(['(app)', 'sites', '[id]'])).toBe(true);
    expect(hidesTabBar(['(app)', 'sites'])).toBe(false);
    expect(hidesTabBar(['(app)', 'sites', 'new'])).toBe(false);
    expect(hidesTabBar(['(app)', 'today'])).toBe(false);
  });
});
