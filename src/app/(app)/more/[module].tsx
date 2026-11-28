import { useLocalSearchParams } from 'expo-router';
import { NavBar, Screen } from '@/components/Chrome';
import { ComingSoon } from '@/components/ComingSoon';
import { EmptyState } from '@/components/Surfaces';
import { findModule } from '@/features/more/modules';
import { AppText } from '@/components/AppText';

export default function ModulePlaceholder() {
  const { module } = useLocalSearchParams<{ module: string }>();
  const m = findModule(module);
  return (
    <Screen>
      <NavBar title={m?.label ?? 'Not found'} />
      {m ? (
        <>
          <AppText variant="largeTitle" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{m.label}</AppText>
          <ComingSoon phase={m.phase} items={m.items} />
        </>
      ) : (
        <EmptyState title="This page doesn't exist" />
      )}
    </Screen>
  );
}
