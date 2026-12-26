/**
 * Back goes to where you came from, also across tabs. Today, Search, Pay and others open pages that
 * live on another tab (a worker's profile is on More), and the router alone goes back to whatever was
 * left open on that tab, or to Today. This remembers which tab each such page was opened from.
 */
import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { router } from 'expo-router';

type Nested = { index?: number; routes: { key?: string; name: string }[] };
type TabRoute = { key: string; name: string; state?: unknown };
type TabState = { index: number; routes: TabRoute[] };

export const topPage = (route: TabRoute) => {
  const s = route.state as Nested | undefined;
  return s?.routes[s.index ?? s.routes.length - 1];
};

type Here = { tab: string; page: string; canPop: boolean };
let here: Here | null = null;
/** Why the next tab change happens: a tab was tapped, or we are going back. Otherwise a link opened a page. */
let moving: 'tap' | 'back' | null = null;
let toTab: (key: string) => void = () => {};
/** Page key → key of the tab it was opened from. */
const origins = new Map<string, string>();

export const tabTapped = () => { moving = 'tap'; };

/** Leaves a page opened from another tab and returns there. False when it wasn't opened from another tab. */
function backToOrigin(): boolean {
  const from = here && origins.get(here.page);
  if (!here || !from) return false;
  origins.delete(here.page);
  if (here.canPop) router.back();
  moving = 'back';
  toTab(from);
  return true;
}

/** Use instead of router.back() on pages inside the tabs. */
export const goBack = () => { if (!backToOrigin()) router.back(); };

/** Called by the tab bar, which is mounted on every page and knows which tab is open. */
export function useTabOrigins(state: TabState, navigateToTab: (key: string) => void) {
  const route = state.routes[state.index];
  const top = topPage(route);
  const page = top?.key ?? route.key;
  const canPop = ((route.state as Nested | undefined)?.index ?? 0) > 0;
  const go = useRef(navigateToTab);

  useEffect(() => {
    go.current = navigateToTab;
    toTab = (key) => go.current(key);
  });

  useEffect(() => {
    const last = here;
    here = { tab: route.key, page, canPop };
    if (!last || last.tab === route.key) return;
    if (moving !== 'back') {
      // Today is home: back from it leaves the app, as before.
      if (moving === 'tap' || route.name === 'today') origins.delete(page);
      else origins.set(page, last.tab);
    }
    moving = null;
  }, [route.key, route.name, page, canPop]);

  // The phone's back button. Registered again on every page, so it is asked before the router's own.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', backToOrigin);
    return () => sub.remove();
  }, [page]);

  useEffect(() => () => { here = null; moving = null; origins.clear(); }, []);
}
