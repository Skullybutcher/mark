import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { Suspense, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { canPlayTrailerInApp, TrailerPlayer } from '@/components/TrailerPlayer';
import { useTheme } from '@/context/ThemeContext';
import { fetchMediaTrailer } from '@/lib/queries';
import { getYouTubeVideoId, minimumYouTubePlayerSize } from '@/lib/youtube';
import { elevation, radius, spacing, typography } from '@/theme';
import type { MediaType } from '@/types/api';

export type TrailerSelection = { title: string } & ({ url: string } | { type: MediaType; id: number });

export function TrailerModal({ selection, onClose }: { selection: TrailerSelection; onClose: () => void }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [playbackError, setPlaybackError] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const request = 'type' in selection ? selection : null;
  const lookup = useQuery({
    queryKey: ['trailer', request?.type, request?.id],
    queryFn: () => request ? fetchMediaTrailer(request.type, request.id) : null,
    enabled: !!request,
  });
  const url = 'url' in selection ? selection.url : lookup.data?.url;
  const videoId = url ? getYouTubeVideoId(url) : null;
  const loading = !!request && lookup.isPending && lookup.fetchStatus !== 'paused';
  const lookupFailed = !!request && (lookup.isError || lookup.fetchStatus === 'paused');
  const playerWidth = Math.min(800, Math.max(0, width - insets.left - insets.right - 2 * (spacing.pageMargin + elevation.borderWidth)));
  const playerHeight = Math.ceil(Math.max(minimumYouTubePlayerSize, playerWidth / elevation.backdropAspectRatio));
  const playerFits = playerWidth >= minimumYouTubePlayerSize;
  const loadingIndicator = <ActivityIndicator accessibilityLabel="Loading trailer" color={theme.onSurface} />;

  function openYouTube() {
    if (!videoId) return;
    setLinkError(false);
    void Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`).catch(() => setLinkError(true));
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}
      presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent>
      <ScrollView style={{ backgroundColor: theme.scrim + 'DA' }}
        contentContainerStyle={[styles.overlay, {
          paddingTop: insets.top + spacing.gutterLg, paddingBottom: insets.bottom + spacing.gutterLg,
          paddingLeft: insets.left + spacing.pageMargin, paddingRight: insets.right + spacing.pageMargin,
        }]}>
        <View accessibilityViewIsModal style={[styles.panel, { width: playerWidth + 2 * elevation.borderWidth, backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, typography.titleSm, { color: theme.onSurface }]}>
              {selection.title} trailer
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close trailer" onPress={onClose}
              hitSlop={spacing.gutterSm} style={styles.close}>
              <Ionicons name="close" size={typography.headlineLg.fontSize} color={theme.onSurface} />
            </Pressable>
          </View>

          <View style={[styles.player, { height: playerHeight, backgroundColor: theme.surface }]}>
            {loading ? loadingIndicator
              : videoId && playerFits && canPlayTrailerInApp && !playbackError ? (
                <Suspense fallback={loadingIndicator}>
                  <TrailerPlayer videoId={videoId} title={selection.title} width={playerWidth} height={playerHeight}
                    onError={() => setPlaybackError(true)} />
                </Suspense>
              ) : (
                <View style={styles.message}>
                  <Text accessibilityRole="alert" style={[typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
                    {playbackError ? 'This trailer couldn’t play here.'
                      : lookupFailed ? 'Couldn’t load the trailer.'
                      : !videoId ? 'No trailer is available.'
                      : !canPlayTrailerInApp ? 'Update the app to watch trailers here.' : 'The trailer needs a larger window.'}
                  </Text>
                  {lookupFailed && (
                    <Pressable accessibilityRole="button" onPress={() => void lookup.refetch()} hitSlop={spacing.gutterXs}>
                      <Text style={[typography.labelMd, { color: theme.onSurface }]}>Try again</Text>
                    </Pressable>
                  )}
                </View>
              )}
          </View>

          {videoId && (
            <View style={styles.footer}>
              <Pressable accessibilityRole="link" onPress={openYouTube} hitSlop={spacing.gutterXs} style={styles.link}>
                <Text style={[typography.labelMd, { color: theme.onSurface }]}>Watch on YouTube</Text>
                <Ionicons name="open-outline" size={typography.labelMd.fontSize} color={theme.onSurfaceVariant} />
              </Pressable>
              {linkError && <Text accessibilityRole="alert" style={[typography.labelSm, { color: theme.onSurfaceVariant }]}>Couldn’t open YouTube.</Text>}
            </View>
          )}
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  panel: { borderWidth: elevation.borderWidth, borderRadius: radius.lg, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm, paddingHorizontal: spacing.gutterLg },
  title: { flex: 1, paddingVertical: spacing.gutterMd },
  close: { paddingVertical: spacing.gutterMd },
  player: { alignItems: 'center', justifyContent: 'center' },
  message: { alignItems: 'center', gap: spacing.gutterSm, padding: spacing.gutterLg },
  center: { textAlign: 'center' },
  footer: { alignItems: 'flex-end', padding: spacing.gutterLg, gap: spacing.gutterSm },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm },
});
