import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { AppText } from './AppText';

/**
 * Bottom sheet (canvas `.sheet`): scrim, grab handle, 20 px top corners. Back button / scrim tap closes.
 * `scroll` lets a long body (a list of sites, every tool) scroll inside the sheet's 85% height;
 * leave it off when the body has its own vertical ScrollView.
 */
export function Sheet({ visible, onClose, title, children, scroll }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; scroll?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: scroll ? 0 : insets.bottom + 24 }]} accessibilityViewIsModal>
          <View style={[styles.grab, { backgroundColor: colors.line2 }]} />
          {title ? <AppText variant="title2" accessibilityRole="header">{title}</AppText> : null}
          {scroll ? (
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 16, paddingBottom: insets.bottom + 24 }}
              keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator nestedScrollEnabled>
              {children}
            </ScrollView>
          ) : children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    paddingHorizontal: 16, paddingTop: 8, gap: 16, maxHeight: '85%' },
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center' },
});
