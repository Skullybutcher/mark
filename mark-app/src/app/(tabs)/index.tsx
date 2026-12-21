import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useSettings } from '@/context/SettingsContext';
import { MediaBannerCard } from '@/components/MediaBannerCard';
import { MediaTypeSwitcher } from '@/components/MediaTypeSwitcher';
import { FeedSkeleton, RequestError } from '@/components/QueryFeedback';
import { MissingApiKeyError } from '@/lib/api';
import { mediaKey, useHomeFeed } from '@/lib/queries';
import { useTheme } from '@/context/ThemeContext';
import { type MediaType } from '@/types/api';
import { elevation, radius, spacing, typography } from '@/theme';



function CardSeparator() {
  return <View style={styles.separator} />;
}

export default function HomeScreen() {
  const { theme } = useTheme();

  const { user } = useSettings();
  const { top, left, right } = useSafeAreaInsets();
  const [category, setCategory] = useState<MediaType>('movie');
  const [searchHeight, setSearchHeight] = useState(typography.bodyMd.lineHeight + 2 * (spacing.gutterMd + elevation.borderWidth));
  const feed = useHomeFeed(category);
  const missingToken = feed.error instanceof MissingApiKeyError;
  return (
    <View style={[styles.screen, { backgroundColor: theme.surface }]}>
      <View style={[styles.header, { paddingTop: top + spacing.gutterLg, paddingLeft: left + spacing.pageMargin, paddingRight: right + spacing.pageMargin, borderBottomColor: theme.outline }]}>
        <View style={styles.searchRow}>
          <View
            onLayout={({ nativeEvent }) => {
              if (nativeEvent.layout.height > 0) setSearchHeight(nativeEvent.layout.height);
            }}
            style={[styles.searchPill, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
            <Pressable accessibilityRole="button" onPress={() => router.push('/search')} style={styles.search}>
              <Ionicons name="search-outline" size={18} color={theme.onSurfaceVariant} />
              <Text numberOfLines={1} style={[typography.bodyMd, styles.searchText, { color: theme.onSurfaceVariant }]}>
                Search movies &amp; TV shows...
              </Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Open Settings"
            onPress={() => router.push('/settings')} hitSlop={spacing.gutterXs}>
            <ProfileAvatar user={user} size={searchHeight} />
          </Pressable>
        </View>

        <MediaTypeSwitcher category={category} onChange={setCategory} />
      </View>

      <FlashList
        key={category}
        data={missingToken ? [] : feed.data?.pages.flatMap((page) => page.items) ?? []}
        keyExtractor={mediaKey}
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={() => void feed.refetch()}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetching && !feed.isFetchNextPageError) void feed.fetchNextPage();
        }}
        ListEmptyComponent={feed.isPending ? <FeedSkeleton /> : feed.error
          ? <RequestError error={feed.error} onRetry={() => void feed.refetch()} />
          : <Text style={[typography.bodyMd, { color: theme.onSurfaceVariant }]}>No titles available.</Text>}
        ListFooterComponent={!missingToken && feed.data && feed.error
          ? <RequestError error={feed.error} onRetry={() => void (feed.isFetchNextPageError ? feed.fetchNextPage() : feed.refetch())} />
          : null}
        ItemSeparatorComponent={CardSeparator}
        contentContainerStyle={styles.feed}
        renderItem={({ item }) => (
          <MediaBannerCard
            item={item}
            onPress={() => router.push({ pathname: '/media/[type]/[id]', params: { type: item.media_type, id: item.tmdb_id } })}
          />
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
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterMd },
  searchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
    borderWidth: elevation.borderWidth,
    overflow: 'hidden',
  },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
    paddingLeft: spacing.gutterMd,
    paddingVertical: spacing.gutterMd,
  },
  searchText: { flex: 1 },
  separator: { height: spacing.cardGap },
  feed: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterLg,
    paddingBottom: spacing.tabBarClearance,
  },
});
