import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { font, radius } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

/**
 * Short messages at the bottom that go away by themselves, with Undo where an action can be
 * taken back (big apps do this instead of "OK" pop-ups). One at a time; a new one replaces the last.
 */
export type ToastInput = {
  title: string;
  body?: string;
  tone?: 'ok' | 'bad' | 'info';
  /** Shows an Undo button; the toast says "Undone" once it has run. */
  undo?: () => Promise<unknown> | void;
  /** Milliseconds on screen. Default 4 s, 6 s with Undo, 7 s for errors. */
  duration?: number;
};
type ToastApi = {
  show: (t: ToastInput) => void;
  ok: (title: string, opts?: Omit<ToastInput, 'title' | 'tone'>) => void;
  error: (title: string, body?: string) => void;
  info: (title: string, body?: string) => void;
};

const Ctx = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const t = useContext(Ctx);
  if (!t) throw new Error('useToast needs ToastProvider');
  return t;
}

type Shown = ToastInput & { key: number };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Shown | null>(null);
  const seq = useRef(0);
  const show = useCallback((t: ToastInput) => {
    seq.current += 1;
    setToast({ ...t, key: seq.current });
    AccessibilityInfo.announceForAccessibility([t.title, t.body].filter(Boolean).join('. '));
  }, []);
  const api = useMemo<ToastApi>(() => ({
    show,
    ok: (title, opts) => show({ ...opts, title, tone: 'ok' }),
    error: (title, body) => show({ title, body, tone: 'bad' }),
    info: (title, body) => show({ title, body, tone: 'info' }),
  }), [show]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {toast ? <ToastView key={toast.key} toast={toast} onDone={() => setToast((cur) => (cur?.key === toast.key ? null : cur))} onReplace={show} /> : null}
    </Ctx.Provider>
  );
}

function ToastView({ toast, onDone, onReplace }: { toast: Shown; onDone: () => void; onReplace: (t: ToastInput) => void }) {
  const { colors, isDark } = useTheme();
  // The toast is dark on a light app and light on a dark one; Undo needs a blue that reads on it.
  const undoColor = isDark ? '#0071E3' : '#64B5FF';
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));
  const [busy, setBusy] = useState(false);
  const duration = toast.duration ?? (toast.tone === 'bad' ? 7000 : toast.undo ? 6000 : 4000);

  const hide = useCallback(() => {
    Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => onDone());
  }, [anim, onDone]);

  useEffect(() => {
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
    const t = setTimeout(hide, duration);
    return () => clearTimeout(t);
  }, [anim, duration, hide]);

  const undo = async () => {
    if (!toast.undo || busy) return;
    setBusy(true);
    try {
      await toast.undo();
      onReplace({ title: 'Undone', tone: 'info', duration: 2500 });
    } catch (e) {
      onReplace({ title: 'Couldn’t undo', body: (e as Error).message, tone: 'bad' });
    }
  };

  const icon = toast.tone === 'bad' ? 'alert' : toast.tone === 'ok' ? 'check' : null;
  const iconBg = toast.tone === 'bad' ? colors.bad : colors.ok;
  return (
    <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite"
      style={[s.wrap, { bottom: insets.bottom + 76, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
      <Pressable accessibilityRole="alert" accessibilityLabel={[toast.title, toast.body].filter(Boolean).join('. ')} onPress={hide}
        style={[s.box, { backgroundColor: colors.ink, boxShadow: colors.shadowLift }]}>
        {icon ? (
          <View style={[s.icon, { backgroundColor: iconBg }]}><Icon name={icon} size={14} color="#FFFFFF" strokeWidth={3} /></View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText style={{ color: colors.canvas, fontFamily: font.semibold, fontSize: 15 }} numberOfLines={2}>{toast.title}</AppText>
          {toast.body ? <AppText style={{ color: colors.canvas, opacity: 0.75, fontSize: 13, lineHeight: 18 }} numberOfLines={3}>{toast.body}</AppText> : null}
        </View>
        {toast.undo ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={undo} disabled={busy} hitSlop={10} style={s.undo}>
            <AppText style={{ color: undoColor, fontFamily: font.semibold, fontSize: 15, opacity: busy ? 0.5 : 1 }}>Undo</AppText>
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  box: { width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.control + 2, minHeight: 52 },
  icon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  undo: { minHeight: 36, paddingHorizontal: 8, justifyContent: 'center' },
});
