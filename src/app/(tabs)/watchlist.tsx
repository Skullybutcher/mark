import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MediaBannerCard } from '@/components/MediaBannerCard';
import { MediaTypeSwitcher } from '@/components/MediaTypeSwitcher';
import { FeedSkeleton, RequestError } from '@/components/QueryFeedback';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { getWatchlistTitles, type WatchlistTitle } from '@/lib/library';
import { mediaKey, useLibraryByType, useRemoveWatchlistTitles, useUpdateMediaState } from '@/lib/queries';
import type { MediaType } from '@/types/api';
import { elevation, radius, spacing, tabularNums, typography } from '@/theme';

const sortOptions = [
  { value: 'default', label: 'Default order' },
  { value: 'title', label: 'Title A–Z' },
  { value: 'rating', label: 'Highest rated' },
] as const;

type Sort = (typeof sortOptions)[number]['value'];

function CardSeparator() {
  return <View style={styles.separator} />;
}

function SelectionButton({ label, onPress, disabled = false, primary = false }: {
  label: string; onPress: () => void; disabled?: boolean; primary?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.selectionButton, {
        backgroundColor: primary ? theme.primary : theme.surfaceCard,
        borderColor: primary ? theme.primary : theme.outline,
        opacity: disabled ? 0.5 : 1,
      }]}>
      <Text style={[typography.labelMd, { color: primary ? theme.onPrimary : theme.onSurface }]}>{label}</Text>
    </Pressable>
  );
}

export default function WatchlistScreen() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  return <Watchlist key={uid ? `account:${uid}` : 'guest'} uid={uid} />;
}

function Watchlist({ uid }: { uid: string | null }) {
  const { theme } = useTheme();
  const action = useUpdateMediaState();
  const remove = useRemoveWatchlistTitles(uid);
  const { top, bottom, left, right } = useSafeAreaInsets();
  const [category, setCategory] = useState<MediaType>('movie');
  const [sort, setSort] = useState<Sort>('default');
  const [showSort, setShowSort] = useState(false);
  const [selection, setSelection] = useState<Map<string, WatchlistTitle> | null>(null);
  const [selectingAll, setSelectingAll] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const [feedback, setFeedback] = useState('');
  const removing = useRef(false);

  const libraries = useLibraryByType({ status: 'watchlist' });
  const library = libraries[category];
  const hasTitles = (libraries.counts.movie ?? 0) > 0 || (libraries.counts.tv ?? 0) > 0;
  const results = library.data?.pages.flatMap((page) => page.items) ?? [];
  const selectedCount = selection?.size ?? 0;
  if (sort === 'title') results.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'rating') results.sort((a, b) => (b.vote_average ?? -1) - (a.vote_average ?? -1) || a.title.localeCompare(b.title));

  function startSelection(item?: WatchlistTitle) {
    if (selectingAll || action.isSaving) return;
    setSelectionError('');
    setFeedback('');
    setShowSort(false);
    setSelection(item ? new Map([[mediaKey(item), item]]) : new Map());
    void Haptics.selectionAsync().catch(() => {});
  }

  function toggleTitle(item: WatchlistTitle) {
    if (selectingAll || action.isSaving) return;
    setSelectionError('');
    setSelection((current) => {
      if (!current) return current;
      const next = new Map(current);
      const key = mediaKey(item);
      if (!next.delete(key)) next.set(key, item);
      return next;
    });
    void Haptics.selectionAsync().catch(() => {});
  }

  async function selectAll() {
    if (!selection || selectingAll || action.isSaving) return;
    setSelectingAll(true);
    setSelectionError('');
    void Haptics.selectionAsync().catch(() => {});
    try {
      const items = await getWatchlistTitles(uid);
      setSelection(new Map(items.map((item) => [mediaKey(item), item])));
    } catch {
      setSelectionError('Couldn’t select all titles. Try again.');
    } finally {
      setSelectingAll(false);
    }
  }

  function cancelSelection() {
    setSelection(null);
    setSelectionError('');
  }

  async function confirmRemoval() {
    if (!selection?.size || removing.current || action.isSaving) return;
    removing.current = true;
    setSelectionError('');
    try {
      const removed = await remove.mutateAsync([...selection.values()]);
      setConfirming(false);
      cancelSelection();
      setFeedback(removed
        ? `Removed ${removed} ${removed === 1 ? 'title' : 'titles'} from Watchlist.`
        : 'Those titles are no longer on your Watchlist.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      setConfirming(false);
      setSelectionError('Couldn’t remove the selected titles. Try again.');
    } finally {
      removing.current = false;
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.surface, paddingLeft: left, paddingRight: right }]}>
      <View style={[styles.header, { paddingTop: top + spacing.gutterLg, borderBottomColor: theme.outline }]}>
        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={[typography.headlineLg, { color: theme.onSurface }]}>Watchlist</Text>
          {selection ? (
            <SelectionButton label="Cancel" onPress={cancelSelection} disabled={selectingAll || remove.isPending} />
          ) : (
            <View style={styles.headingActions}>
              {hasTitles && (
                <SelectionButton label="Select" onPress={() => startSelection()} disabled={action.isSaving} />
              )}
              <Pressable accessibilityRole="button" accessibilityLabel="Sort watchlist"
                accessibilityState={{ expanded: showSort }} onPress={() => setShowSort((previous) => !previous)}
                style={[styles.sortButton, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
                <Ionicons name="options-outline" size={typography.headlineMd.fontSize} color={theme.onSurface} />
              </Pressable>
            </View>
          )}
        </View>

        <MediaTypeSwitcher category={category} onChange={setCategory} counts={libraries.counts} solid />
        {action.error && <RequestError error={action.error} onRetry={action.retry} />}
        {!!selectionError && <Text accessibilityRole="alert" style={[typography.bodyMd, { color: theme.onSurface }]}>{selectionError}</Text>}
        {!!feedback && <Text accessibilityLiveRegion="polite" style={[typography.labelSm, { color: theme.onSurfaceVariant }]}>{feedback}</Text>}

        {selection && (
          <View style={styles.selectionBar}>
            <Text accessibilityLiveRegion="polite" style={[typography.labelMd, tabularNums, { color: theme.onSurface }]}>
              {selectedCount} selected
            </Text>
            <View style={styles.headingActions}>
              <SelectionButton label={selectingAll ? 'Selecting…' : 'Select All'}
                onPress={() => void selectAll()} disabled={selectingAll || action.isSaving} />
              <SelectionButton label="Remove" primary onPress={() => setConfirming(true)}
                disabled={!selectedCount || selectingAll || action.isSaving} />
            </View>
          </View>
        )}

        {showSort && (
          <View style={styles.sortOptions}>
            {sortOptions.map(({ value, label }) => (
              <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: sort === value }}
                onPress={() => { setSort(value); setShowSort(false); }}
                style={[styles.count, {
                  backgroundColor: sort === value ? theme.primary : theme.surfaceCard,
                  borderColor: sort === value ? theme.primary : theme.outline,
                }]}>
                <Text style={[typography.labelSm, { color: sort === value ? theme.onPrimary : theme.onSurface }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <FlashList
        key={category}
        data={results}
        extraData={selection}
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
            <Ionicons name="bookmark-outline" size={typography.headlineLg.fontSize} color={theme.onSurfaceVariant} />
            <Text style={[typography.titleSm, { color: theme.onSurface }]}>
              {category === 'movie' ? 'No movies in your watchlist' : 'No TV shows in your watchlist'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <MediaBannerCard
            item={item}
            selected={selection ? selection.has(mediaKey(item)) : undefined}
            onLongPress={selection ? undefined : () => startSelection(item)}
            onPress={() => {
              if (selection) toggleTitle(item);
              else router.push({ pathname: '/media/[type]/[id]', params: { type: item.media_type, id: item.tmdb_id } });
            }}
            onMarkWatched={selection ? undefined : () => {
              if (action.isSaving) return;
              action.update(item, { status: 'watched' });
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            }}
          />
        )}
      />
      {confirming && (
        <Modal transparent animationType="fade" onRequestClose={() => { if (!removing.current) setConfirming(false); }}>
          <View style={[styles.confirmOverlay, {
            backgroundColor: theme.scrim + 'B3',
            paddingTop: top + spacing.gutterLg, paddingBottom: bottom + spacing.gutterLg,
            paddingLeft: left + spacing.pageMargin, paddingRight: right + spacing.pageMargin,
          }]}>
            <View accessibilityViewIsModal style={[styles.confirmCard, {
              backgroundColor: theme.surfaceCard, borderColor: theme.outline,
            }]}>
              <Text accessibilityRole="header" style={[typography.headlineMd, { color: theme.onSurface }]}>
                Remove {selectedCount} {selectedCount === 1 ? 'title' : 'titles'} from Watchlist?
              </Text>
              <Text style={[typography.bodyMd, { color: theme.onSurfaceVariant }]}>Any likes on these titles will be kept.</Text>
              <View style={styles.confirmActions}>
                <SelectionButton label="Cancel" onPress={() => setConfirming(false)} disabled={remove.isPending} />
                <SelectionButton label={remove.isPending ? 'Removing…' : 'Remove titles'} primary
                  onPress={() => void confirmRemoval()} disabled={action.isSaving} />
              </View>
            </View>
          </View>
        </Modal>
      )}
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
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.gutterSm },
  headingActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.gutterSm },
  selectionBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.gutterSm },
  selectionButton: {
    paddingHorizontal: spacing.gutterMd, paddingVertical: spacing.gutterSm,
    borderWidth: elevation.borderWidth, borderRadius: radius.full,
  },
  confirmOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  confirmCard: {
    width: '100%', maxWidth: spacing.gutterXl * 20, padding: spacing.gutterLg, gap: spacing.gutterMd,
    borderWidth: elevation.borderWidth, borderRadius: radius.lg,
  },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.gutterSm },
  count: {
    paddingVertical: spacing.gutterXs,
    paddingHorizontal: spacing.gutterSm,
    borderWidth: elevation.borderWidth,
    borderRadius: radius.full,
  },
  sortButton: { padding: spacing.gutterSm, borderWidth: elevation.borderWidth, borderRadius: radius.full },
  sortOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.gutterSm },
  feed: {
    paddingTop: spacing.gutterLg,
    paddingHorizontal: spacing.pageMargin,
    paddingBottom: spacing.tabBarClearance,
  },
  separator: { height: spacing.cardGap },
  empty: { alignItems: 'center', paddingVertical: spacing.gutterXl * 2, gap: spacing.gutterMd },
});
