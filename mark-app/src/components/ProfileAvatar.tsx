import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { LocalProfile } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
import { elevation, radius, typography } from '@/theme';

export function ProfileAvatar({ user, size }: { user: LocalProfile | null; size: number }) {
  const { theme } = useTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials = user?.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'M';
  const photo = user?.photoUrl ?? null;
  const photoKey = photo === null ? null : String(photo);

  return (
    <View style={[styles.avatar, { width: size, height: size, borderColor: theme.outline, backgroundColor: theme.surfaceMuted }]}>
      {photo !== null && photoKey !== failedUrl
        ? <Image source={photo} recyclingKey={photoKey ?? undefined} contentFit="cover" style={StyleSheet.absoluteFill} onError={() => setFailedUrl(photoKey)} />
        : <Text style={[typography.labelMd, { color: theme.onSurface }]}>{initials}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { borderWidth: elevation.borderWidth, borderRadius: radius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
