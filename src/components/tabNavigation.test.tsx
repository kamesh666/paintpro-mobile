import { BackHandler, Pressable, Text } from 'react-native';
import { Stack, Tabs, router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { TabBar } from './TabBar';
import { goBack } from './tabOrigins';

jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('./Icon', () => ({ Icon: () => null }));

const page = (name: string) => function Page() { return <Text>{name}</Text>; };
const Layout = () => <Stack />;
const app = {
  _layout: {
    default: () => (
      <Tabs backBehavior="initialRoute" tabBar={(p) => <TabBar {...p} />}>
        <Tabs.Screen name="today" options={{ title: 'Today' }} />
        <Tabs.Screen name="sites" options={{ title: 'Projects' }} />
        <Tabs.Screen name="attendance" options={{ title: 'Attendance' }} />
        <Tabs.Screen name="pay" options={{ title: 'Pay' }} />
        <Tabs.Screen name="search" options={{ title: 'Search', href: null }} />
        <Tabs.Screen name="more" options={{ title: 'More' }} />
      </Tabs>
    ),
    unstable_settings: { anchor: 'today' },
  },
  today: page('today'),
  'sites/_layout': Layout,
  'sites/index': page('list'),
  'sites/new': page('new project'),
  'sites/[id]': () => <Pressable accessibilityLabel="Back to Projects" onPress={() => router.dismissTo('/sites')}><Text>project</Text></Pressable>,
  attendance: page('attendance'),
  search: page('search'),
  'pay/_layout': Layout,
  'pay/index': page('pay list'),
  'pay/[labourId]': page('pay worker'),
  'more/_layout': { default: Layout, unstable_settings: { anchor: 'index' } },
  'more/index': page('menu'),
  'more/settings': page('settings'),
  'more/materials': page('materials'),
  'more/painters/[id]': page('worker'),
};
const path = () => (screen as unknown as { getPathname(): string }).getPathname();
const start = () => renderRouter(app, { initialUrl: '/today' });
const push = (href: string) => act(async () => router.push(href as never));
const back = () => act(async () => goBack());
// Android asks the newest listener first and stops at the first that handles it.
let listeners: Parameters<typeof BackHandler.addEventListener>[1][] = [];
beforeEach(() => {
  listeners = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, fn) => {
    listeners.push(fn);
    return { remove: () => { listeners = listeners.filter((l) => l !== fn); } };
  });
});
const phoneBack = () => act(async () => { [...listeners].reverse().some((l) => l({} as never)); });
const tab = (name: string) => act(async () => { fireEvent.press(screen.getByRole('tab', { name })); });

it('opens the project list after a project was opened from Today', async () => {
  await start();
  await push('/sites/1');
  await back(); // the phone's own back: to Today, where it was opened
  expect(path()).toBe('/today');
  await tab('Projects');
  expect(path()).toBe('/sites');
});

it('goes from a project to the list with "‹ Projects", however it was opened', async () => {
  await start();
  await push('/sites/1');
  await act(async () => { fireEvent.press(screen.getByLabelText('Back to Projects')); });
  expect(path()).toBe('/sites');
  await push('/sites/2');
  await act(async () => { fireEvent.press(screen.getByLabelText('Back to Projects')); });
  expect(path()).toBe('/sites');
});

it('opens the More menu after a tool was opened from Today', async () => {
  await start();
  await push('/more/settings');
  await tab('Today');
  await tab('More');
  expect(path()).toBe('/more');
});

it('keeps a half-filled new project open', async () => {
  await start();
  await tab('Projects');
  await push('/sites/new');
  await tab('Today');
  await tab('Projects');
  expect(path()).toBe('/sites/new');
});

it('goes to the list when several projects were opened one after another', async () => {
  await start();
  await tab('Projects');
  await push('/sites/1');
  await push('/sites/2');
  await act(async () => { fireEvent.press(screen.getByLabelText('Back to Projects')); });
  expect(path()).toBe('/sites');
  await back();
  expect(path()).toBe('/today');
});

it('opens the menu when More is tapped while a tool is open', async () => {
  await start();
  await tab('More');
  await push('/more/settings');
  await tab('More');
  expect(path()).toBe('/more');
  await back();
  expect(path()).toBe('/today');
});

it('opens the pay list, not the last worker', async () => {
  await start();
  await tab('Pay');
  await push('/pay/7');
  await tab('Today');
  await tab('Pay');
  expect(path()).toBe('/pay');
});

describe.each([['the page', back], ['the phone', phoneBack]])('back on %s', (_, goBackOnce) => {
  it('returns to the tab a page was opened from, even with something left open on its tab', async () => {
    await start();
    await tab('More');
    await push('/more/materials');
    await tab('Pay');
    await push('/pay/7');
    await push('/more/painters/7');
    await goBackOnce();
    expect(path()).toBe('/pay/7');
    await goBackOnce();
    expect(path()).toBe('/pay');
  });

  it('returns through every tab on the way: search, project, attendance', async () => {
    await start();
    await push('/search');
    await push('/sites/1');
    await push('/attendance');
    await goBackOnce();
    expect(path()).toBe('/sites/1');
    await goBackOnce();
    expect(path()).toBe('/search');
    await goBackOnce();
    expect(path()).toBe('/today');
  });

  it('returns from a project to Materials', async () => {
    await start();
    await tab('Projects');
    await tab('More');
    await push('/more/materials');
    await push('/sites/1');
    await goBackOnce();
    expect(path()).toBe('/more/materials');
    await goBackOnce();
    expect(path()).toBe('/more');
  });

  it('goes to Today, not an earlier tab, after a tab was tapped', async () => {
    await start();
    await push('/attendance');
    await tab('Pay');
    await tab('Attendance');
    await goBackOnce();
    expect(path()).toBe('/today');
  });
});
