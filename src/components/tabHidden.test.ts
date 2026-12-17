import { isHiddenTab } from './tabHidden';

describe('tab bar hidden routes', () => {
  it('hides tabs marked either way expo-router does it, and shows the rest', () => {
    expect(isHiddenTab({ hidden: true })).toBe(true); // expo-router 58.0
    expect(isHiddenTab({ tabBarItemStyle: { display: 'none' }, tabBarButton: () => null })).toBe(true); // 58.1
    expect(isHiddenTab({ title: 'Today' })).toBe(false);
    expect(isHiddenTab({ tabBarItemStyle: { paddingTop: 4 } })).toBe(false);
    expect(isHiddenTab({ tabBarItemStyle: [{ paddingTop: 4 }, { display: 'none' }] })).toBe(true);
  });
});
