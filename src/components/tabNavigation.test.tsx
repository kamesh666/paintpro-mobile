import { Pressable, Text } from 'react-native';
import { Stack, Tabs, router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { TabBar } from './TabBar';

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
  'more/_layout': { default: Layout, unstable_settings: { anchor: 'index' } },
  'more/index': page('menu'),
  'more/settings': page('settings'),
};
const path = () => (screen as unknown as { getPathname(): string }).getPathname();
const start = () => renderRouter(app, { initialUrl: '/today' });
const push = (href: string) => act(async () => router.push(href as never));
const back = () => act(async () => router.back());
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
