import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/context/ThemeContext';
import { mediaKey } from '@/lib/queries';
import type { MediaCard } from '@/types/api';
import { elevation, motion, radius, sharedColors, spacing, tabularNums, typography } from '@/theme';

type Props = {
  item: MediaCard;
  onPress: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  onMarkWatched?: () => void;
  showLikedIndicator?: boolean;
};

export function MediaBannerCard({ item, onPress, onLongPress, selected, onMarkWatched, showLikedIndicator = false }: Props) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const status = item.user.status === 'watchlist' ? 'Watchlist' : item.user.status === 'watched' ? 'Watched' : null;
  const icon = item.user.status === 'watchlist' ? 'bookmark' : item.user.is_liked && !showLikedIndicator ? 'heart' : 'checkmark';

  return (
    <Animated.View style={pressStyle}>
      <Pressable
        accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
        accessibilityLabel={selected === undefined ? undefined : item.title}
        accessibilityState={selected === undefined ? undefined : { checked: selected }}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={() => { scale.set(withTiming(motion.cardPress.scale, { duration: motion.cardPress.duration })); }}
        onPressOut={() => { scale.set(withTiming(1, { duration: motion.cardPress.duration })); }}
        style={[styles.card, { backgroundColor: theme.surfaceCard, borderColor: selected ? theme.primary : theme.outline }]}>
        <Image source={item.backdrop_url ?? item.poster_url} recyclingKey={mediaKey(item)} contentFit="cover" style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={[`${theme.scrim}00`, `${theme.scrim}4D`, `${theme.scrim}E6`]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {status && !onMarkWatched && selected === undefined && (
          <View pointerEvents="none" style={styles.badges}>
            <BlurView intensity={12} tint={theme.mode} style={[styles.pill, { borderColor: theme.glassBorder }]}>
              <View style={[styles.pillContent, { backgroundColor: theme.statusPillBg }]}>
                <Ionicons name={icon} size={typography.labelSm.lineHeight} color={icon === 'heart' ? theme.likeActive : theme.onSurface} />
                <Text style={[typography.labelSm, { color: theme.onSurface }]}>{status}</Text>
              </View>
            </BlurView>
            {showLikedIndicator && item.user.is_liked && (
              <View accessibilityLabel="Liked"
                style={[styles.likedBadge, { backgroundColor: theme.statusPillBg, borderColor: theme.glassBorder }]}>
                <Ionicons name="heart" size={typography.labelSm.fontSize} color={theme.likeActive} />
              </View>
            )}
          </View>
        )}
        {selected !== undefined && (
          <View pointerEvents="none" style={[styles.corner, styles.liked, {
            backgroundColor: selected ? theme.primary : theme.surfaceCard,
            borderColor: selected ? theme.primary : theme.outline,
          }]}>
            <Ionicons name={selected ? 'checkmark' : 'ellipse-outline'} size={typography.titleSm.fontSize}
              color={selected ? theme.onPrimary : theme.onSurfaceVariant} />
          </View>
        )}
        <View style={[styles.caption, onMarkWatched && styles.captionWithAction]}>
          <Text numberOfLines={2} style={[typography.headlineMd, { color: sharedColors.onBackdrop }]}>
            {item.title}
          </Text>
          <Text numberOfLines={1} style={[typography.labelSm, tabularNums, { color: sharedColors.onBackdropMuted }]}>
            {[item.release_year, item.vote_average?.toFixed(1)].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Pressable>
      {onMarkWatched && item.user.is_liked && (
        <View accessibilityLabel="Liked" pointerEvents="none"
          style={[styles.corner, styles.liked, { backgroundColor: theme.statusPillBg, borderColor: theme.glassBorder }]}>
          <Ionicons name="heart" size={typography.labelSm.fontSize} color={theme.likeActive} />
        </View>
      )}
      {onMarkWatched && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${item.title} as watched`}
          onPress={onMarkWatched}
          style={[styles.corner, styles.quickAction, { backgroundColor: theme.statusPillBg, borderColor: theme.glassBorder }]}>
          <Ionicons name="checkmark" size={typography.titleSm.fontSize} color={theme.onSurface} />
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    aspectRatio: elevation.backdropAspectRatio,
    borderRadius: radius.lg,
    borderWidth: elevation.borderWidth,
    overflow: 'hidden',
  },
  badges: {
    position: 'absolute',
    top: spacing.gutterMd,
    right: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterXs,
  },
  likedBadge: {
    borderRadius: radius.full,
    borderWidth: elevation.borderWidth,
    padding: spacing.gutterSm,
  },
  pill: {
    borderWidth: elevation.borderWidth,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  pillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterXs,
    paddingHorizontal: spacing.gutterSm,
    paddingVertical: spacing.gutterXs,
  },
  corner: {
    position: 'absolute',
    right: spacing.gutterMd,
    borderRadius: radius.full,
    borderWidth: elevation.borderWidth,
    padding: spacing.gutterSm,
  },
  liked: { top: spacing.gutterMd },
  quickAction: { bottom: spacing.gutterMd },
  captionWithAction: {
    right: spacing.gutterMd + typography.titleSm.fontSize + 2 * spacing.gutterSm + 2 * elevation.borderWidth + spacing.gutterSm,
  },
  caption: {
    position: 'absolute',
    bottom: spacing.gutterMd,
    left: spacing.gutterMd,
    right: spacing.gutterMd,
    gap: spacing.gutterXs,
  },
});
