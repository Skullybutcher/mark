import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';

import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
import type { SeriesSeason } from '@/types/api';
import { RequestError } from './QueryFeedback';
import { elevation, episodeRatingPalette, episodeRatingTiers, motion, radius, spacing, tabularNums, typography } from '@/theme';

type EpisodeRatingSource = 'imdb' | 'tmdb';

const sources = [
  { id: 'imdb', label: 'IMDb' },
  { id: 'tmdb', label: 'TMDB' },
] as const;

function tierFor(value: number) {
  const rounded = Number(value.toFixed(1));
  return episodeRatingTiers.find(({ minimum }) => rounded >= minimum)?.key ?? 'garbage';
}

const emptySeasons: readonly SeriesSeason[] = [];

export function EpisodeRatingsMatrix({ seasons = emptySeasons, loading, error, onRetry }: {
  seasons?: readonly SeriesSeason[];
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
}) {
  const { theme } = useTheme();
  const { episodeRatingsSource } = useSettings();
  const { fontScale } = useWindowDimensions();
  const [selectedSource, setSource] = useState<EpisodeRatingSource>();
  const hasImdb = seasons.some((season) => season.episodes.some((episode) => episode.imdb_rating != null));
  const source = hasImdb ? selectedSource ?? episodeRatingsSource : 'tmdb';
  const palette = episodeRatingPalette[theme.mode];
  const rowSize = Math.ceil(typography.labelSm.lineHeight * Math.max(1, fontScale)) + 2 * spacing.gutterXs;
  const columnSize = Math.ceil(typography.labelSm.fontSize * 2.6 * Math.max(1, fontScale)) + spacing.gutterXs;

  const { columns, rows } = useMemo(() => {
    const numbers = new Set<number>();
    const columns = [...seasons].sort((a, b) => a.season_number - b.season_number).map((season) => {
      const episodes = new Map(season.episodes.map((episode) => [
        episode.episode_number, source === 'imdb' ? episode.imdb_rating : episode.tmdb_rating,
      ] as const));
      for (const number of episodes.keys()) numbers.add(number);
      return {
        number: season.season_number,
        episodes,
        average: source === 'imdb' ? season.imdb_avg : season.tmdb_avg,
      };
    });
    return { columns, rows: [...numbers].sort((a, b) => a - b) };
  }, [seasons, source]);

  function selectSource(next: EpisodeRatingSource) {
    if (next === source) return;
    setSource(next);
    void Haptics.selectionAsync().catch(() => {});
  }

  const labelStyle = [typography.labelSm, tabularNums, { color: theme.onSurfaceVariant }];
  const rowStyle = { height: rowSize };
  const averageRowStyle = {
    height: rowSize + elevation.ratingUnderline,
    borderTopColor: theme.outline,
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[typography.titleSm, { color: theme.onSurface }]}>Episode Ratings</Text>
        <View accessibilityRole="tablist" style={[styles.switcher, { backgroundColor: theme.surfaceMuted, borderColor: theme.outline }]}>
          {sources.map(({ id, label }) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: source === id, disabled: id === 'imdb' && !hasImdb }}
              disabled={id === 'imdb' && !hasImdb} onPress={() => selectSource(id)} style={[styles.source, source === id && { backgroundColor: theme.primary }]}>
              <Text style={[typography.labelSm, { color: source === id ? theme.onPrimary : theme.onSurfaceVariant }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.legend}>
        {episodeRatingTiers.map(({ key, label }) => (
          <View key={key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: palette[key].fill }]} />
            <Text style={labelStyle}>{label}</Text>
          </View>
        ))}
      </View>

      {loading ? (
        <View accessibilityLabel="Loading episode ratings" accessibilityState={{ busy: true }} style={styles.column}>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} style={styles.skeletonRow}>
              {[0, 1, 2, 3, 4].map((column) => (
                <View key={column} style={[styles.cell, styles.season, rowStyle, { backgroundColor: theme.surfaceMuted }]} />
              ))}
            </View>
          ))}
        </View>
      ) : error && rows.length === 0 ? (
        <RequestError error={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <Text style={labelStyle}>No episode ratings available for this series.</Text>
      ) : (
        <>
          <View style={styles.matrix}>
            <View style={styles.column}>
              <View style={rowStyle} />
              {rows.map((number) => (
                <View key={number} style={[styles.episodeLabel, rowStyle]}>
                  <Text style={labelStyle}>E{number}</Text>
                </View>
              ))}
              <View style={[styles.average, styles.episodeLabel, averageRowStyle]}>
                <Text style={labelStyle}>AVG.</Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator
              accessibilityLabel="Season ratings" style={styles.seasons}
              contentContainerStyle={styles.seasonContent}>
              {columns.map(({ number, episodes, average }) => (
                <View key={number} style={[styles.column, styles.season, { minWidth: columnSize }]}>
                  <View style={[styles.center, rowStyle]}>
                    <Text style={labelStyle}>S{number}</Text>
                  </View>
                  {rows.map((episode) => {
                    const score = episodes.get(episode);
                    const rated = score != null;
                    const colors = rated ? palette[tierFor(score)] : null;
                    const value = rated ? score.toFixed(1) : score === null ? '?' : '–';
                    return (
                      <View key={episode} accessible
                        accessibilityLabel={`Season ${number}, episode ${episode}: ${rated ? value : score === null ? 'unrated' : 'no episode'}`}
                        style={[styles.center, styles.cell, rowStyle, { backgroundColor: colors?.fill ?? theme.surfaceMuted }]}>
                        <Animated.Text key={source}
                          entering={FadeIn.duration(motion.stateChange.duration).easing(Easing.bezier(...motion.stateChange.bezier))}
                          style={[typography.labelSm, tabularNums, styles.emphasis, { color: colors?.text ?? theme.onSurfaceMuted }]}>
                          {value}
                        </Animated.Text>
                      </View>
                    );
                  })}
                  <View accessibilityLabel={`Season ${number} average: ${average?.toFixed(1) ?? 'unrated'}`}
                    style={[styles.average, styles.center, averageRowStyle]}>
                    <Text style={[typography.labelSm, tabularNums, styles.emphasis, { color: theme.onSurface }]}>
                      {average?.toFixed(1) ?? '–'}
                    </Text>
                    <View style={[styles.underline, { backgroundColor: average === null ? theme.surfaceMuted : palette[tierFor(average)].fill }]} />
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
          {error && <RequestError error={error} onRetry={onRetry} />}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.gutterMd, gap: spacing.gutterMd, borderRadius: radius.lg, borderWidth: elevation.borderWidth },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.gutterSm },
  switcher: { flexDirection: 'row', borderWidth: elevation.borderWidth, borderRadius: radius.full, padding: spacing.gutterXs },
  source: { borderRadius: radius.full, paddingHorizontal: spacing.gutterSm, paddingVertical: spacing.gutterXs },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.gutterMd, rowGap: spacing.gutterXs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterXs },
  dot: { width: spacing.gutterXs, height: spacing.gutterXs, borderRadius: radius.full },
  skeletonRow: { flexDirection: 'row', gap: spacing.gutterXs },
  matrix: { flexDirection: 'row', gap: spacing.gutterSm },
  column: { gap: spacing.gutterXs },
  seasons: { flex: 1 },
  seasonContent: { flexGrow: 1, gap: spacing.gutterXs },
  season: { flexGrow: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  episodeLabel: { justifyContent: 'center' },
  cell: { borderRadius: radius.ratingCell },
  emphasis: { fontFamily: typography.headlineMd.fontFamily },
  average: { borderTopWidth: elevation.borderWidth },
  underline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: elevation.ratingUnderline, borderRadius: radius.full },
});
