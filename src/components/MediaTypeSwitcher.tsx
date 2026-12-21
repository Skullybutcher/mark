import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/context/ThemeContext';
import type { MediaType } from '@/types/api';
import { elevation, motion, radius, spacing, tabularNums, typography } from '@/theme';

const categories = [
  { type: 'movie', title: 'Movies' },
  { type: 'tv', title: 'TV Shows' },
] as const;

export function MediaTypeSwitcher({ category, onChange, solid = false, counts }: {
  category: MediaType;
  onChange: (type: MediaType) => void;
  solid?: boolean;
  counts?: Partial<Record<MediaType, number>>;
}) {
  const { theme } = useTheme();
  const position = useSharedValue(category === 'tv' ? 1 : 0);
  const segmentWidth = useSharedValue(0);
  const indicatorStyle = useAnimatedStyle(() => ({
    width: segmentWidth.value / 2,
    transform: [{ translateX: position.value * segmentWidth.value / 2 }],
  }));

  function selectCategory(type: MediaType, index: number) {
    if (type === category) return;
    onChange(type);
    position.set(withTiming(index, {
      duration: motion.stateChange.duration,
      easing: Easing.bezier(...motion.stateChange.bezier),
    }));
    void Haptics.selectionAsync().catch(() => {});
  }

  return (
    <View style={[styles.segments, { backgroundColor: solid ? theme.surfaceCard : theme.glassBg, borderColor: theme.glassBorder }]}>
      <BlurView intensity={24} tint={theme.mode} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View
        accessibilityRole="tablist"
        onLayout={({ nativeEvent }) => { segmentWidth.set(nativeEvent.layout.width); }}
        style={styles.segmentRow}>
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { backgroundColor: solid ? theme.primary : theme.surfaceMuted, borderColor: theme.glassBorder }, indicatorStyle]}
        />
        {categories.map(({ type, title }, index) => {
          const selected = category === type;
          const count = counts?.[type];
          const color = selected ? (solid ? theme.onPrimary : theme.onSurface) : theme.onSurfaceVariant;
          return (
            <Pressable
              key={type}
              accessibilityRole="tab"
              accessibilityLabel={count === undefined ? title : `${title}, ${count}`}
              accessibilityState={{ selected }}
              onPress={() => selectCategory(type, index)}
              style={styles.segment}>
              <Text style={[typography.labelMd, styles.label, { color }]}>{title}</Text>
              {count !== undefined && (
                <Text style={[typography.labelSm, tabularNums, styles.count, { color, borderColor: theme.onSurfaceVariant }]}>
                  {count.toLocaleString()}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  segments: {
    padding: spacing.gutterXs,
    borderRadius: radius.full,
    borderWidth: elevation.borderWidth,
    overflow: 'hidden',
  },
  segmentRow: { flexDirection: 'row' },
  indicator: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.full,
    borderWidth: elevation.borderWidth,
  },
  segment: {
    flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center',
    gap: spacing.gutterXs, paddingVertical: spacing.gutterSm, paddingHorizontal: spacing.gutterXs,
  },
  label: { textAlign: 'center', flexShrink: 1 },
  count: {
    borderRadius: radius.full, borderWidth: elevation.borderWidth,
    paddingHorizontal: spacing.gutterXs, textAlign: 'center',
  },
});
