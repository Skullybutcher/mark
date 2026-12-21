import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeedSkeleton, RequestError } from '@/components/QueryFeedback';
import { TrailerModal, type TrailerSelection } from '@/components/TrailerModal';
import { MissingApiKeyError } from '@/lib/api';
import { mediaKey, useSearchMedia, useUpdateMediaState } from '@/lib/queries';
import { useTheme } from '@/context/ThemeContext';
import { type MediaCard, type WatchStatus, type MediaType } from '@/types/api';
import { elevation, radius, sharedColors, spacing, tabularNums, typography } from '@/theme';

const filters = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Shows' },
] as const;

type Filter = MediaType | 'all';
type Action = Exclude<WatchStatus, 'none'> | 'like';

const actions = [
  { value: 'watchlist', label: 'Watchlist', icon: 'bookmark-outline', activeIcon: 'bookmark' },
  { value: 'watched', label: 'Watched', icon: 'checkmark', activeIcon: 'checkmark' },
  { value: 'like', label: 'Like', icon: 'heart-outline', activeIcon: 'heart' },
] as const;

function ResultCard({ item, saving, onAction, onPlayTrailer }: {
  item: MediaCard;
  saving: boolean;
  onAction: (action: Action) => void;
  onPlayTrailer: () => void;
}) {
  const { theme } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${item.title}`}
        onPress={() => router.push({ pathname: '/media/[type]/[id]', params: { type: item.media_type, id: item.tmdb_id } })}
        style={[styles.banner, { backgroundColor: theme.surfaceMuted }]}>
        <Image source={item.backdrop_url ?? item.poster_url} contentFit="cover" recyclingKey={mediaKey(item)} style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={[`${theme.scrim}00`, `${theme.scrim}E6`]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={[styles.badge, { backgroundColor: theme.statusPillBg, borderColor: theme.glassBorder }]}>
          <Text style={[typography.labelSm, { color: theme.onSurface }]}>{item.media_type === 'movie' ? 'MOVIE' : 'TV'}</Text>
        </View>
        <View style={styles.caption}>
          <Text numberOfLines={2} style={[styles.grow, typography.headlineMd, { color: sharedColors.onBackdrop }]}>{item.title}</Text>
          <Text style={[typography.labelSm, tabularNums, { color: sharedColors.onBackdropMuted }]}>{item.release_year}</Text>
        </View>
      </Pressable>
      <View style={styles.cardBody}>
        <View style={styles.actionRow}>
          <Pressable accessibilityRole="button" onPress={onPlayTrailer}
            style={[styles.trailer, { backgroundColor: theme.primary }]}>
            <Ionicons name="play" size={typography.labelSm.fontSize} color={theme.onPrimary} />
            <Text style={[typography.labelMd, { color: theme.onPrimary }]}>Play Trailer</Text>
          </Pressable>
          <View style={styles.actions}>
            {actions.map(({ value, label, icon, activeIcon }) => {
              const active = value === 'like' ? item.user.is_liked : item.user.status === value;
              const filled = active && value !== 'like';
              return (
                <Pressable key={value} accessibilityRole="togglebutton" accessibilityLabel={label}
                  disabled={saving} accessibilityState={{ checked: active, disabled: saving }} onPress={() => onAction(value)}
                  style={[styles.action, { backgroundColor: filled ? theme.primary : theme.surface, borderColor: theme.outline }]}>
                  <Ionicons name={active ? activeIcon : icon} size={typography.headlineMd.fontSize}
                    color={filled ? theme.onPrimary : active ? theme.likeActive : theme.onSurfaceVariant}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

function ResultSeparator() {
  return <View style={styles.separator} />;
}

export default function SearchScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const list = useRef<React.ComponentRef<typeof FlashList<MediaCard>>>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [trailer, setTrailer] = useState<TrailerSelection | null>(null);
  const search = useSearchMedia(query);
  const action = useUpdateMediaState();
  const results = search.isCurrent && !(search.error instanceof MissingApiKeyError)
    ? (search.data?.items ?? []).filter((item) => filter === 'all' || filter === item.media_type)
    : [];

  function updateQuery(text: string) {
    setQuery(text);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }

  function toggleAction(item: MediaCard, kind: Action) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (kind === 'like') action.update(item, { is_liked: !item.user.is_liked });
    else action.update(item, { status: item.user.status === kind ? 'none' : kind });
  }

  function playTrailer(item: MediaCard) {
    Keyboard.dismiss();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setTrailer({ title: item.title, type: item.media_type, id: item.tmdb_id });
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.surface, paddingLeft: insets.left, paddingRight: insets.right }]}>
      {trailer && <TrailerModal selection={trailer} onClose={() => setTrailer(null)} />}
      <View style={[styles.header, { paddingTop: insets.top + spacing.gutterLg, borderBottomColor: theme.outline }]}>
        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
            <Ionicons name="search-outline" size={typography.headlineMd.fontSize} color={theme.onSurface} />
            <TextInput
              ref={input}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search movies and TV shows"
              placeholder="Search movies & TV shows..."
              placeholderTextColor={theme.onSurfaceVariant}
              keyboardAppearance={theme.mode}
              returnKeyType="search"
              maxLength={200}
              value={query}
              onChangeText={updateQuery}
              style={[styles.input, typography.bodyMd, { color: theme.onSurface }]}
            />
            {query.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={spacing.gutterXs}
                onPress={() => { updateQuery(''); input.current?.focus(); }}
                style={[styles.clear, { backgroundColor: theme.surfaceMuted }]}>
                <Ionicons name="close" size={typography.labelMd.fontSize} color={theme.onSurface} />
              </Pressable>
            )}
          </View>
          <Pressable accessibilityRole="button" hitSlop={spacing.gutterSm}
            onPress={() => { Keyboard.dismiss(); router.back(); }}>
            <Text style={[typography.labelMd, { color: theme.onSurfaceVariant }]}>Cancel</Text>
          </Pressable>
        </View>
        <View style={styles.filters}>
          {filters.map(({ value, label }) => (
            <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: filter === value }}
              onPress={() => {
                setFilter(value);
                list.current?.scrollToOffset({ offset: 0, animated: false });
              }}
              style={[styles.filter, {
                backgroundColor: filter === value ? theme.primary : theme.surfaceCard,
                borderColor: filter === value ? theme.primary : theme.outline,
              }]}>
              <Text style={[typography.labelSm, { color: filter === value ? theme.onPrimary : theme.onSurfaceVariant }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <FlashList
        ref={list}
        data={results}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.feed, { paddingBottom: insets.bottom + spacing.gutterLg }]}
        keyExtractor={mediaKey}
        ItemSeparatorComponent={ResultSeparator}
        ListHeaderComponent={action.error ? <RequestError error={action.error} onRetry={action.retry} /> : null}
        ListEmptyComponent={search.isDebouncing || (search.isCurrent && search.isPending) ? <FeedSkeleton />
          : search.isCurrent && search.error ? <RequestError error={search.error} onRetry={() => void search.refetch()} />
          : <Text style={[typography.bodyMd, { color: theme.onSurfaceVariant }]}>
            {query.trim() ? 'No matching titles.' : 'Search for a movie or TV show.'}
          </Text>}
        renderItem={({ item }) => (
          <ResultCard key={mediaKey(item)} item={item} saving={action.isSaving}
            onAction={(action) => toggleAction(item, action)} onPlayTrailer={() => playTrailer(item)} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  header: { paddingHorizontal: spacing.pageMargin, paddingBottom: spacing.gutterMd, gap: spacing.gutterMd, borderBottomWidth: elevation.borderWidth },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterMd },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radius.full, borderWidth: elevation.borderWidth, paddingHorizontal: spacing.gutterMd, gap: spacing.gutterSm },
  input: { flex: 1, minWidth: 0, paddingVertical: spacing.gutterSm },
  clear: { borderRadius: radius.full, padding: spacing.gutterXs },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.gutterSm },
  filter: { borderRadius: radius.full, borderWidth: elevation.borderWidth, paddingHorizontal: spacing.gutterMd, paddingVertical: spacing.gutterXs },
  feed: { paddingHorizontal: spacing.pageMargin, paddingTop: spacing.gutterLg },
  separator: { height: spacing.cardGap },
  card: { borderRadius: radius.lg, borderWidth: elevation.borderWidth, overflow: 'hidden' },
  banner: { width: '100%', aspectRatio: elevation.backdropAspectRatio, overflow: 'hidden' },
  badge: { position: 'absolute', right: spacing.gutterMd, top: spacing.gutterMd, paddingHorizontal: spacing.gutterSm, paddingVertical: spacing.gutterXs, borderRadius: radius.full, borderWidth: elevation.borderWidth },
  caption: { position: 'absolute', bottom: spacing.gutterMd, left: spacing.gutterMd, right: spacing.gutterMd, flexDirection: 'row', alignItems: 'flex-end', gap: spacing.gutterSm },
  cardBody: { padding: spacing.gutterMd, gap: spacing.gutterMd },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.gutterSm },
  trailer: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterXs, borderRadius: radius.full, paddingVertical: spacing.gutterSm, paddingHorizontal: spacing.gutterMd },
  actions: { flexDirection: 'row', gap: spacing.gutterSm },
  action: { borderRadius: radius.full, borderWidth: elevation.borderWidth, padding: spacing.gutterSm, alignItems: 'center', justifyContent: 'center' },
});
