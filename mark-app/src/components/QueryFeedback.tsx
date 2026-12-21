import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MarkGlyph } from '@/components/MarkGlyph';
import { MissingApiKeyError } from '@/lib/api';
import { useTheme } from '@/context/ThemeContext';
import { elevation, radius, spacing, typography } from '@/theme';

export function FeedSkeleton() {
  const { theme } = useTheme();
  return (
    <View accessibilityLabel="Loading titles" accessibilityState={{ busy: true }} style={styles.skeletons}>
      {[0, 1, 2].map((index) => (
        <View key={index} style={[styles.skeleton, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
          {index === 0 && <MarkGlyph size={spacing.gutterXl} decorative />}
        </View>
      ))}
    </View>
  );
}

export function RequestError({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const { theme } = useTheme();
  const missingToken = error instanceof MissingApiKeyError && error.provider === 'tmdb';
  const action = missingToken ? () => router.push('/settings') : onRetry;
  return (
    <View style={styles.feedback}>
      <Text accessibilityRole="alert" style={[typography.bodyMd, { color: theme.onSurfaceVariant }]}>{error.message}</Text>
      {action && (
        <Pressable accessibilityRole="button" onPress={action}
          style={[styles.retry, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
          <Text style={[typography.labelMd, { color: theme.onSurface }]}>{missingToken ? 'Open Settings' : 'Retry'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  skeletons: { gap: spacing.cardGap },
  skeleton: { alignItems: 'center', justifyContent: 'center', width: '100%', aspectRatio: elevation.backdropAspectRatio, borderRadius: radius.lg, borderWidth: elevation.borderWidth },
  feedback: { gap: spacing.gutterSm, paddingVertical: spacing.gutterMd, alignItems: 'center' },
  retry: { paddingVertical: spacing.gutterSm, paddingHorizontal: spacing.gutterMd, borderRadius: radius.full, borderWidth: elevation.borderWidth },
});
