import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { dark, light, type Palette } from './tokens';

export type ThemePreference = 'light' | 'dark' | 'system';
const KEY = 'paintpro.theme';

type ThemeValue = {
  colors: Palette;
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>(() => {
    try {
      const saved = Storage.getItemSync(KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  });

  useEffect(() => {
    Storage.setItem(KEY, preference).catch(() => {});
  }, [preference]);

  const value = useMemo<ThemeValue>(() => {
    const isDark = preference === 'system' ? system === 'dark' : preference === 'dark';
    return { colors: isDark ? dark : light, isDark, preference, setPreference: setPref };
  }, [preference, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
