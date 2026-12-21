import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MediaBannerCard } from '@/components/MediaBannerCard';
import { MediaTypeSwitcher } from '@/components/MediaTypeSwitcher';
import { FeedSkeleton, RequestError } from '@/components/QueryFeedback';
import { mediaKey, useLibraryByType } from '@/lib/queries';
import { useTheme } from '@/context/ThemeContext';
import type { MediaType } from '@/types/api';
import { elevation, radius, spacing, typography } from '@/theme';

function CardSeparator() {
  return <View style={styles.separator} />;
}

export default function WatchedScreen() {
  const { theme } = useTheme();

  const { top, left, right } = useSafeAreaInsets();
  const [category, setCategory] = useState<MediaType>('movie');
  const [likedOnly, setLikedOnly] = useState(false);

  const libraries = useLibraryByType({ status: 'watched', liked: likedOnly ? true : undefined });
  const library = libraries[category];
  const results = library.data?.pages.flatMap((page) => page.items) ?? [];
  const categoryLabel = category === 'movie' ? 'movies' : 'TV shows';

  function toggleLikedOnly() {
    setLikedOnly((previous) => !previous);
    void Haptics.selectionAsync().catch(() => {});
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.surface, paddingLeft: left, paddingRight: right }]}>
      <View style={[styles.header, { paddingTop: top + spacing.gutterLg, borderBottomColor: theme.outline }]}>
        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={[typography.headlineLg, { color: theme.onSurface }]}>Watched</Text>
          <Pressable
            accessibilityRole="togglebutton"
            accessibilityLabel="Liked only"
            accessibilityState={{ checked: likedOnly }}
            onPress={toggleLikedOnly}
            style={[styles.filter, {
              backgroundColor: likedOnly ? theme.primary : theme.surfaceCard,
              borderColor: likedOnly ? theme.primary : theme.outline,
            }]}>
            <Ionicons name={likedOnly ? 'heart' : 'options-outline'} size={typography.headlineMd.fontSize}
              color={likedOnly ? theme.onPrimary : theme.onSurface} />
            {likedOnly && <Text style={[typography.labelSm, { color: theme.onPrimary }]}>Liked only</Text>}
          </Pressable>
        </View>

        <MediaTypeSwitcher category={category} onChange={setCategory} counts={libraries.counts} solid />
      </View>

      <FlashList
        key={`${category}:${likedOnly}`}
        data={results}
        keyExtractor={mediaKey}
        refreshing={library.isRefetching && !library.isFetchingNextPage}
        onRefresh={libraries.refetch}
        onEndReached={() => {
          if (library.hasNextPage && !library.isFetching && !library.isFetchNextPageError) void library.fetchNextPage();
        }}
        ListFooterComponent={library.data && library.error
          ? <RequestError error={library.error} onRetry={() => void (library.isFetchNextPageError ? library.fetchNextPage() : library.refetch())} />
          : null}
        ItemSeparatorComponent={CardSeparator}
        contentContainerStyle={styles.feed}
        ListEmptyComponent={library.isPending ? <FeedSkeleton /> : library.error ? <RequestError error={library.error} onRetry={() => void library.refetch()} /> : (
          <View style={styles.empty}>
            <Ionicons name={likedOnly ? 'heart-outline' : 'checkmark-circle-outline'}
              size={typography.headlineLg.fontSize} color={theme.onSurfaceVariant} />
            <Text style={[typography.titleSm, { color: theme.onSurface }]}>
              {likedOnly ? `No liked ${categoryLabel}` : `No watched ${categoryLabel}`}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <MediaBannerCard item={item} showLikedIndicator
            onPress={() => router.push({ pathname: '/media/[type]/[id]', params: { type: item.media_type, id: item.tmdb_id } })} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: spacing.pageMargin,
    paddingBottom: spacing.gutterMd,
    gap: spacing.gutterMd,
    borderBottomWidth: elevation.borderWidth,
  },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.gutterSm },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterXs,
    padding: spacing.gutterSm,
    borderWidth: elevation.borderWidth,
    borderRadius: radius.full,
  },
  feed: {
    paddingTop: spacing.gutterLg,
    paddingHorizontal: spacing.pageMargin,
    paddingBottom: spacing.tabBarClearance,
  },
  separator: { height: spacing.cardGap },
  empty: { alignItems: 'center', paddingVertical: spacing.gutterXl * 2, gap: spacing.gutterMd },
});
