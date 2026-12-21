import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/context/ThemeContext';
import { elevation, radius, spacing, typography } from '@/theme';

const icons = {
  back: [require('@/assets/onboarding/back.svg'), 18],
  mark: [require('@/assets/onboarding/mark.svg'), 28],
  google: [require('@/assets/onboarding/google.svg'), 16],
  keyShield: [require('@/assets/onboarding/key-shield.svg'), 18],
  vaultShield: [require('@/assets/onboarding/vault-shield.svg'), 36],
  sqlite: [require('@/assets/onboarding/vault-sqlite.svg'), 14],
  keychain: [require('@/assets/onboarding/vault-key.svg'), 14],
  private: [require('@/assets/onboarding/vault-private.svg'), 14],
} as const;

export function OnboardingIcon({ name, color }: { name: keyof typeof icons; color: string }) {
  const [source, size] = icons[name];
  return <Image accessible={false} source={source} tintColor={color} style={{ width: size, height: size }} />;
}

export function OnboardingBack({ onPress, disabled = false }: { onPress: () => void; disabled?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" accessibilityState={{ disabled }}
      disabled={disabled} hitSlop={spacing.gutterXs} onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.back, { borderColor: theme.outline, backgroundColor: theme.surfaceCard }]}>
      <OnboardingIcon name="back" color={theme.onSurface} />
    </Pressable>
  );
}

export function OnboardingPrimary({ label, icon, onPress, disabled = false, busy = false }: {
  label: string;
  icon?: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy} onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.primary, {
        backgroundColor: disabled && !busy ? theme.surfaceMuted : theme.primary,
        opacity: pressed ? 0.8 : 1,
      }]}>
      {busy ? <ActivityIndicator size="small" color={theme.onPrimary} /> : icon}
      <Text style={[typography.labelMd, { color: disabled && !busy ? theme.onSurfaceVariant : theme.onPrimary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: {
    alignSelf: 'flex-start', padding: spacing.gutterSm, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center', borderWidth: elevation.borderWidth,
  },
  primary: {
    paddingHorizontal: spacing.gutterLg, paddingVertical: spacing.gutterMd,
    borderRadius: radius.full, flexDirection: 'row', justifyContent: 'center',
    alignItems: 'center', gap: spacing.gutterSm,
  },
});
