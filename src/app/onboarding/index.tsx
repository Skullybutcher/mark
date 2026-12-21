import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OnboardingIcon, OnboardingPrimary } from '@/components/OnboardingControls';
import { useTheme } from '@/context/ThemeContext';
import { elevation, episodeRatingPalette, motion, radius, spacing, tabularNums, typography } from '@/theme';

const slides = [
  { id: 'gallery', title: 'Editorial Gallery', copy: 'Discover movies and TV in a widescreen gallery built around the imagery.' },
  { id: 'ratings', title: 'Dual Ratings & Episode Heatmaps', copy: 'Compare TMDB and IMDb ratings, and see how each season unfolds episode by episode.' },
  { id: 'privacy', title: 'Private & Strictly Yours', copy: 'Your library and API keys stay on this device by default. Optional Google sign-in syncs your library across devices.' },
] as const;

const stills = [
  // Public-domain film stills from Wikimedia Commons.
  { source: require('@/assets/onboarding/moon.jpg'), title: 'A Trip to the Moon' },
  { source: require('@/assets/onboarding/caligari.jpg'), title: 'The Cabinet of Dr. Caligari' },
];

const scoreRows = [
  [{ score: '8.7', tier: 'great' }, { score: '9.1', tier: 'awesome' }, { score: '8.4', tier: 'great' }, { score: '9.3', tier: 'awesome' }],
  [{ score: '7.5', tier: 'good' }, { score: '6.8', tier: 'average' }, { score: '8.1', tier: 'great' }, { score: '8.9', tier: 'great' }],
  [{ score: '8.2', tier: 'great' }, { score: '7.9', tier: 'good' }, { score: '9.2', tier: 'awesome' }, { score: '9.5', tier: 'awesome' }],
] as const;

const badges = [
  { id: 'sqlite', title: 'On-Device SQLite' },
  { id: 'keychain', title: Platform.OS === 'web' ? 'Browser Session' : 'Encrypted Keychain' },
  { id: 'private', title: 'Local by Default' },
] as const;

const dotTransition = LinearTransition.duration(motion.stateChange.duration)
  .easing(Easing.bezier(...motion.stateChange.bezier)).reduceMotion(ReduceMotion.System);

function Gallery() {
  const { theme } = useTheme();
  return (
    <View style={styles.gallery}>
      {stills.map(({ source, title }) => (
        <Image key={title} source={source} contentFit="cover" accessible accessibilityLabel={title}
          style={[styles.still, { borderColor: theme.outline, backgroundColor: theme.surfaceCard }]} />
      ))}
    </View>
  );
}

function Ratings() {
  const { theme } = useTheme();
  const palette = episodeRatingPalette[theme.mode];
  const label = [typography.labelSm, { color: theme.onSurfaceVariant }];
  return (
    <View style={[styles.ratings, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
      <View style={styles.ratingRow}>
        {[{ provider: 'TMDB', rating: '8.6' }, { provider: 'IMDb', rating: '8.9' }].map(({ provider, rating }) => (
          <View key={provider} style={[styles.rating, { backgroundColor: theme.surface, borderColor: theme.outline }]}>
            <Text style={label}>{provider}</Text>
            <Text style={[typography.headlineLg, tabularNums, { color: theme.onSurface }]}>{rating}</Text>
          </View>
        ))}
      </View>
      <Text style={[typography.titleSm, { color: theme.onSurface }]}>Episode ratings</Text>
      <View style={styles.grid}>
        <View style={styles.ratingRow}>
          {['Season', 'E1', 'E2', 'E3', 'E4'].map((title) => (
            <Text key={title} style={[styles.cell, label, tabularNums]}>{title}</Text>
          ))}
        </View>
        {scoreRows.map((row, index) => (
          <View key={index} style={styles.ratingRow}>
            <Text style={[styles.cell, label, tabularNums]}>S{index + 1}</Text>
            {row.map(({ score, tier }, episode) => (
              <Text key={episode} accessibilityLabel={`Season ${index + 1}, episode ${episode + 1}: ${score}`}
                style={[styles.cell, typography.labelSm, tabularNums, { backgroundColor: palette[tier].fill, color: palette[tier].text }]}>
                {score}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function Privacy() {
  const { theme } = useTheme();
  const border = { borderColor: theme.outline };
  return (
    <View style={[styles.vault, border, { backgroundColor: theme.surfaceCard }]}>
      <View pointerEvents="none" style={[styles.vaultTopEdge, { backgroundColor: theme.outline }]} />
      <View pointerEvents="none" style={[styles.vaultSideEdge, { backgroundColor: theme.outline }]} />
      <View style={styles.vaultHeader}>
        <View style={styles.vaultStamp}>
          <View style={[styles.stampDot, { backgroundColor: theme.primary }]} />
          <Text style={[typography.labelSm, { color: theme.onSurfaceVariant }]}>LOCAL VAULT</Text>
        </View>
        <Text style={[typography.labelSm, { color: theme.onSurfaceVariant }]}>ON DEVICE</Text>
      </View>
      <View style={[styles.ring, styles.outerRing, border]}>
        <View style={[styles.ring, styles.innerRing, border]}>
          <View style={[styles.ring, styles.vaultGlyph, border, { backgroundColor: theme.surface }]}>
            <OnboardingIcon name="vaultShield" color={theme.onSurface} />
          </View>
        </View>
      </View>
      <View style={styles.badgeRows}>
        <VaultBadge {...badges[0]} />
        <View style={styles.badges}>
          {badges.slice(1).map((badge) => <VaultBadge key={badge.id} {...badge} />)}
        </View>
      </View>
    </View>
  );
}

function VaultBadge({ id, title }: (typeof badges)[number]) {
  const { theme } = useTheme();
  return (
    <View style={[styles.badge, { borderColor: theme.outline, backgroundColor: theme.surface }]}>
      <OnboardingIcon name={id} color={theme.onSurfaceVariant} />
      <Text style={[typography.labelSm, { color: theme.onSurface }]}>{title}</Text>
    </View>
  );
}

const visuals = { gallery: Gallery, ratings: Ratings, privacy: Privacy };

export default function OnboardingSlidesScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<(typeof slides)[number]>>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const lastPage = slides.length - 1;

  function openAuth() {
    router.push('/onboarding/auth');
  }

  return (
    <View style={[styles.screen, {
      backgroundColor: theme.surface, paddingTop: insets.top + spacing.gutterXl,
      paddingBottom: insets.bottom + spacing.gutterXl, paddingLeft: insets.left, paddingRight: insets.right,
    }]}>
      <View style={styles.header}>
        <Text style={[typography.titleSm, { color: theme.onSurface }]}>Mark</Text>
        <Pressable accessibilityRole="button" hitSlop={spacing.gutterSm} onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          openAuth();
        }} style={styles.skip}>
          <Text style={[typography.labelMd, { color: theme.onSurfaceVariant }]}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.viewport} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
        {width > 0 && (
          <FlatList key={width} ref={list} data={slides} keyExtractor={(item) => item.id}
            style={styles.viewport} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            initialScrollIndex={page} initialNumToRender={slides.length} scrollEventThrottle={16}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            onScroll={({ nativeEvent }) => {
              setPage(Math.max(0, Math.min(lastPage, Math.round(nativeEvent.contentOffset.x / width))));
            }}
            renderItem={({ item, index }) => {
              const Visual = visuals[item.id];
              return (
                <ScrollView style={{ width }} contentContainerStyle={styles.slide} showsVerticalScrollIndicator={false}
                  importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={index !== page}>
                  <Visual />
                  <View style={styles.copy}>
                    <Text accessibilityRole="header" style={[styles.center, typography.headlineLg, { color: theme.onSurface }]}>{item.title}</Text>
                    <Text style={[styles.center, typography.bodyMd, { color: theme.onSurfaceVariant }]}>{item.copy}</Text>
                  </View>
                </ScrollView>
              );
            }} />
        )}
      </View>

      <View style={styles.footer}>
        <View style={styles.dots} accessible accessibilityLabel={`Slide ${page + 1} of ${slides.length}`}>
          {slides.map(({ id }, index) => (
            <Animated.View key={id} layout={dotTransition} style={[styles.dot, {
              width: index === page ? spacing.gutterXl : spacing.gutterSm,
              backgroundColor: index === page ? theme.primary : theme.surfaceMuted,
            }]} />
          ))}
        </View>
        <OnboardingPrimary label={page === lastPage ? 'Get Started' : 'Next'} onPress={() => {
          if (page === lastPage) openAuth();
          else list.current?.scrollToIndex({ index: page + 1 });
        }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.pageMargin,
  },
  skip: { paddingHorizontal: spacing.gutterSm, paddingVertical: spacing.gutterXs },
  viewport: { flex: 1 },
  slide: {
    flexGrow: 1, justifyContent: 'center', gap: spacing.gutterXl,
    paddingHorizontal: spacing.pageMargin, paddingVertical: spacing.gutterLg,
  },
  copy: { gap: spacing.gutterSm, paddingHorizontal: spacing.gutterSm },
  center: { textAlign: 'center' },
  gallery: { gap: spacing.gutterSm },
  still: { width: '100%', aspectRatio: elevation.backdropAspectRatio, borderWidth: elevation.borderWidth, borderRadius: radius.lg },
  ratings: { padding: spacing.gutterLg, borderWidth: elevation.borderWidth, borderRadius: radius.lg, gap: spacing.gutterLg },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterXs },
  rating: {
    flex: 1, padding: spacing.gutterMd, borderRadius: radius.default, borderWidth: elevation.borderWidth,
    gap: spacing.gutterXs,
  },
  grid: { gap: spacing.gutterXs },
  cell: { flex: 1, textAlign: 'center', paddingVertical: spacing.gutterSm, borderRadius: radius.ratingCell },
  vault: {
    alignItems: 'center', gap: spacing.gutterXl + spacing.gutterLg,
    paddingVertical: spacing.gutterXl, paddingHorizontal: spacing.gutterLg,
    borderRadius: radius.lg, borderWidth: elevation.borderWidth, overflow: 'hidden',
  },
  vaultTopEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: spacing.gutterMd, opacity: 0.5 },
  vaultSideEdge: { position: 'absolute', top: 0, left: 0, bottom: 0, width: spacing.gutterMd, opacity: 0.5 },
  vaultHeader: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between', gap: spacing.gutterSm },
  vaultStamp: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterXs },
  stampDot: { width: spacing.gutterXs, height: spacing.gutterXs, borderRadius: radius.full },
  ring: { borderWidth: elevation.borderWidth, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  outerRing: { padding: spacing.gutterLg + spacing.gutterXs },
  innerRing: { padding: spacing.gutterXl + spacing.gutterXs },
  vaultGlyph: { padding: spacing.gutterXl - spacing.gutterXs },
  badgeRows: { gap: spacing.gutterSm, alignItems: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.gutterSm },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.gutterXs,
    paddingVertical: spacing.gutterXs, paddingHorizontal: spacing.gutterSm,
    borderWidth: elevation.borderWidth, borderRadius: radius.full,
  },
  footer: { paddingHorizontal: spacing.pageMargin, gap: spacing.gutterLg },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.gutterSm },
  dot: { height: spacing.gutterSm, borderRadius: radius.full },
});
