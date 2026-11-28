import { View } from 'react-native';
import { AppText } from './AppText';
import { Card } from './Surfaces';

/** Placeholder for modules scheduled in later phases (guide §19). */
export function ComingSoon({ phase, items }: { phase: number; items: string[] }) {
  return (
    <Card padded>
      <View style={{ gap: 8 }}>
        <AppText variant="title3">Coming in Phase {phase}</AppText>
        {items.map((i) => (
          <AppText key={i} variant="caption" style={{ fontSize: 14, lineHeight: 20 }}>• {i}</AppText>
        ))}
      </View>
    </Card>
  );
}
