import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as ExpoLinking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EpisodeRatingsMatrix } from '@/components/EpisodeRatingsMatrix';
import { MonochromePortrait } from '@/components/MonochromePortrait';
import { FeedSkeleton, RequestError } from '@/components/QueryFeedback';
import { TrailerModal } from '@/components/TrailerModal';
import { ApiError } from '@/lib/api';
import { mediaKey, useMediaDetail, useSeriesEpisodes, useUpdateMediaState } from '@/lib/queries';
import { useTheme } from '@/context/ThemeContext';
import type { CastMember, MediaDetail as MediaDetailData } from '@/types/api';
import { elevation, radius, sharedColors, spacing, tabularNums, typography } from '@/theme';

function FrostedButton({ label, onPress, children }: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={[styles.frosted, { borderColor: theme.glassBorder }]}>
      <BlurView intensity={16} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[styles.frostedContent, { backgroundColor: theme.scrim + 'B3' }]}>{children}</View>
    </Pressable>
  );
}

function CastPortrait({ member, size }: { member: CastMember; size: number }) {
  const { theme } = useTheme();
  const initials = member.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const fallback = <Text style={[typography.titleSm, { color: theme.onSurface }]}>{initials}</Text>;

  return (
    <View style={[styles.castMember, { width: size }]}>
      <View style={[styles.portrait, { backgroundColor: theme.surfaceMuted, borderColor: theme.outline }]}>
        {member.profile_url
          ? <MonochromePortrait key={member.profile_url} uri={member.profile_url} size={size - 2 * elevation.borderWidth} fallback={fallback} />
          : fallback}
      </View>
      <Text numberOfLines={2} style={[styles.castName, typography.labelSm, { color: theme.onSurface }]}>
        {member.name}
      </Text>
    </View>
  );
}

const statusActions = [
  { value: 'watchlist', label: 'Watchlist', icon: 'bookmark' },
  { value: 'watched', label: 'Watched', icon: 'checkmark-circle-outline' },
] as const;

function MediaDetail({ item }: { item: MediaDetailData }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const action = useUpdateMediaState();
  const { status, is_liked: liked } = item.user;
  const [expanded, setExpanded] = useState(false);
  const [overviewOverflows, setOverviewOverflows] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const photos = item.photos;
  const cast = item.cast ?? [];
  const castSize = Math.max(spacing.gutterXl * 2, (width - 2 * spacing.pageMargin - 4 * spacing.gutterMd) / 5);
  const { runtime_minutes: runtimeMinutes, seasons: seasonCount } = item;
  const duration = runtimeMinutes !== null
    ? `${Math.floor(runtimeMinutes / 60)}h ${String(runtimeMinutes % 60).padStart(2, '0')}m`
    : seasonCount !== null ? `${seasonCount} ${seasonCount === 1 ? 'season' : 'seasons'}` : null;
  const seasonLabel = seasonCount != null ? `${seasonCount} ${seasonCount === 1 ? 'season' : 'seasons'}` : null;
  const isSeries = item.media_type === 'tv';
  const tmdbRating = item.vote_average?.toFixed(1);
  const imdbRating = item.imdb_rating?.toFixed(1);
  const ratings = [imdbRating && `IMDb ${imdbRating}`, tmdbRating && `TMDB ${tmdbRating}`];
  const metadata = [item.release_year, isSeries ? seasonLabel ?? duration : duration, ...ratings].filter(Boolean).join(' · ');
  const episodes = useSeriesEpisodes(item.tmdb_id, isSeries);
  const overviewStyle = [typography.bodyMd, { color: theme.onSurfaceVariant }];

  function haptics() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  async function shareMedia() {
    try {
      const url = ExpoLinking.createURL(`/media/${item.media_type}/${encodeURIComponent(item.tmdb_id)}`);
      await Share.share({ title: item.title, message: `${item.title}${item.release_year ? ` (${item.release_year})` : ''}\n${url}` });
    } catch {
      Alert.alert('Couldn’t share this title');
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.surface }} contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.gutterXl }}
      showsVerticalScrollIndicator={false}>
      <StatusBar style="light" />
      {trailerOpen && item.trailer && (
        <TrailerModal selection={{ title: item.title, url: item.trailer.url }} onClose={() => setTrailerOpen(false)} />
      )}
      <View style={[styles.hero, { backgroundColor: theme.surface }]}>
        <Image source={item.hero_url ?? item.backdrop_url ?? item.poster_url} contentFit="cover" recyclingKey={mediaKey(item)} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={[`${theme.scrim}85`, `${theme.scrim}00`, theme.surface]}
          locations={[0, 0.35, 1]} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View style={[styles.heroNavigation, {
          top: insets.top + spacing.gutterMd,
          left: spacing.pageMargin + insets.left,
          right: spacing.pageMargin + insets.right,
        }]}>
          <FrostedButton label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
            <Ionicons name="arrow-back" size={typography.headlineMd.fontSize} color={sharedColors.onBackdrop} />
          </FrostedButton>
          <FrostedButton label="Share" onPress={shareMedia}>
            <Ionicons name="share-outline" size={typography.headlineMd.fontSize} color={sharedColors.onBackdrop} />
          </FrostedButton>
        </View>
        {item.trailer && <View style={[styles.heroTrailer, { left: spacing.pageMargin + insets.left }]}>
          <FrostedButton label="Watch Trailer" onPress={() => { haptics(); setTrailerOpen(true); }}>
            <Ionicons name="play" size={typography.labelSm.fontSize} color={sharedColors.onBackdrop} />
            <Text style={[typography.labelMd, { color: sharedColors.onBackdrop }]}>Watch Trailer</Text>
          </FrostedButton>
        </View>}
      </View>

      <View style={styles.content}>
        <View style={[styles.page, styles.identity]}>
          <Text accessibilityRole="header" style={[typography.headlineLg, { color: theme.onSurface }]}>{item.title}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.labelMd, tabularNums, { color: theme.onSurfaceVariant }]}>{metadata}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.inline}>
            {item.genres.map((genre) => (
              <View key={genre} style={[styles.genre, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
                <Text style={[typography.labelSm, { color: theme.onSurfaceVariant }]}>{genre}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.page, styles.inline]}>
          {statusActions.map(({ value, label, icon }) => {
            const active = status === value;
            const foreground = active ? theme.onPrimary : theme.onSurface;
            return (
              <Pressable key={value} disabled={action.isSaving} accessibilityRole="togglebutton" accessibilityState={{ checked: active }}
                accessibilityLabel={label}
                onPress={() => { haptics(); action.update(item, { status: active ? 'none' : value }); }}
                style={[styles.action, styles.statusAction, {
                  backgroundColor: active ? theme.primary : theme.surfaceCard,
                  borderColor: active ? theme.primary : theme.outline,
                }]}>
                <Ionicons name={icon} size={typography.labelMd.fontSize} color={foreground} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.labelMd, { color: foreground }]}>{label}</Text>
              </Pressable>
            );
          })}
          <Pressable disabled={action.isSaving} accessibilityRole="togglebutton" accessibilityLabel="Like" accessibilityState={{ checked: liked }}
            onPress={() => { haptics(); action.update(item, { is_liked: !liked }); }}
            style={[styles.action, {
              backgroundColor: liked ? theme.primary : theme.surfaceCard,
              borderColor: liked ? theme.primary : theme.outline,
            }]}>
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={typography.headlineMd.fontSize}
              color={liked ? theme.onPrimary : theme.onSurfaceVariant} />
          </Pressable>
        </View>

        {action.error && <RequestError error={action.error} onRetry={action.retry} />}
        {isSeries && (
          <View style={styles.page}>
            <EpisodeRatingsMatrix
              seasons={episodes.data?.seasons}
              loading={episodes.isPending}
              error={episodes.error}
              onRetry={() => void episodes.refetch()}
            />
          </View>
        )}
        {photos.length > 0 && <View style={styles.section}>
          <View style={[styles.page, styles.sectionHeading]}>
            <Text accessibilityRole="header" style={[typography.titleSm, { color: theme.onSurface }]}>Top Photos</Text>
            <Text style={[typography.labelSm, tabularNums, { color: theme.onSurfaceVariant }]}>{photos.length} {photos.length === 1 ? 'still' : 'stills'}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.page, styles.strip]}>
            {photos.map(({ thumb_url, url }) => (
              <Image key={url} source={thumb_url} contentFit="cover" style={[styles.photo, {
                width: width * 0.62, borderColor: theme.outline, backgroundColor: theme.surfaceCard,
              }]} />
            ))}
          </ScrollView>
        </View>}

        <View style={[styles.page, styles.section]}>
          <Text accessibilityRole="header" style={[typography.titleSm, { color: theme.onSurface }]}>Overview</Text>
          <View>
            <Text accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              onTextLayout={({ nativeEvent }) => setOverviewOverflows(nativeEvent.lines.length > 3)}
              style={[overviewStyle, styles.measureText]}>{item.overview || 'No overview available.'}</Text>
            <Text numberOfLines={expanded ? undefined : 3} style={overviewStyle}>{item.overview || 'No overview available.'}</Text>
          </View>
          {overviewOverflows && (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              onPress={() => setExpanded((previous) => !previous)} style={styles.readMore}>
              <Text style={[typography.labelMd, { color: theme.onSurface }]}>{expanded ? 'Read less' : 'Read more'}</Text>
            </Pressable>
          )}
        </View>

        {cast.length > 0 && (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.page, typography.titleSm, { color: theme.onSurface }]}>Cast</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.page, styles.strip]}>
              {cast.map((member, index) => (
                <CastPortrait key={`${member.tmdb_id}:${index}`} member={member} size={castSize} />
              ))}
            </ScrollView>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

export default function MediaDetailScreen() {
  const { type, id } = useLocalSearchParams<{ type: string; id: string }>();
  const { theme } = useTheme();
  const { top } = useSafeAreaInsets();
  const mediaType = type === 'movie' || type === 'tv' ? type : undefined;
  const mediaId = typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : 0;
  const valid = !!mediaType && Number.isSafeInteger(mediaId) && mediaId > 0;
  const detail = useMediaDetail(mediaType, mediaId);
  const item = detail.data;

  if (valid && !item && (detail.isPending || (detail.error && !(detail.error instanceof ApiError && detail.error.status === 404)))) {
    return (
      <View style={[styles.page, styles.missing, { paddingTop: top + spacing.gutterLg, backgroundColor: theme.surface }]}>
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Text style={[typography.labelMd, { color: theme.onSurface }]}>Go back</Text>
        </Pressable>
        {detail.error ? <RequestError error={detail.error} onRetry={() => void detail.refetch()} /> : <FeedSkeleton />}
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.page, styles.missing, { paddingTop: top + spacing.gutterLg, backgroundColor: theme.surface }]}>
        <Text accessibilityRole="header" style={[typography.headlineMd, { color: theme.onSurface }]}>Title not found</Text>
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Text style={[typography.labelMd, { color: theme.onSurfaceVariant }]}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return <MediaDetail key={mediaKey(item)} item={item} />;
}

const styles = StyleSheet.create({
  castMember: { alignItems: 'center', gap: spacing.gutterSm },
  castName: { textAlign: 'center' },
  portrait: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.full,
    borderWidth: elevation.borderWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { width: '100%', aspectRatio: elevation.backdropAspectRatio, overflow: 'hidden' },
  heroNavigation: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  heroTrailer: { position: 'absolute', bottom: spacing.gutterMd },
  frosted: { overflow: 'hidden', borderRadius: radius.full, borderWidth: elevation.borderWidth },
  frostedContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.gutterXs, padding: spacing.gutterSm },
  content: { paddingTop: spacing.gutterMd, gap: spacing.gutterXl },
  page: { paddingHorizontal: spacing.pageMargin },
  identity: { gap: spacing.gutterSm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm },
  genre: { borderRadius: radius.full, borderWidth: elevation.borderWidth, paddingHorizontal: spacing.gutterMd, paddingVertical: spacing.gutterXs },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.gutterXs, padding: spacing.gutterSm, borderWidth: elevation.borderWidth, borderRadius: radius.full },
  statusAction: { flex: 1, alignSelf: 'stretch' },
  section: { gap: spacing.gutterMd },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  strip: { gap: spacing.gutterMd },
  photo: { aspectRatio: elevation.backdropAspectRatio, borderRadius: radius.lg, borderWidth: elevation.borderWidth },
  measureText: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  readMore: { alignSelf: 'center', padding: spacing.gutterXs },
  missing: { flex: 1, gap: spacing.gutterMd },
});
