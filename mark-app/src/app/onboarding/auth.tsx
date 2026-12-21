import * as Haptics from 'expo-haptics';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OnboardingBack, OnboardingIcon, OnboardingPrimary } from '@/components/OnboardingControls';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { elevation, radius, spacing, typography } from '@/theme';

export default function AuthScreen() {
  const { theme } = useTheme();
  const { user, busy, error, signInWithGoogle } = useAuth();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const continuedWithGoogle = useRef(false);

  useEffect(() => {
    if (pathname === '/onboarding/auth' && user && !continuedWithGoogle.current) {
      continuedWithGoogle.current = true;
      router.push('/onboarding/api-keys');
    }
  }, [pathname, user]);

  const muted = { color: theme.onSurfaceVariant };
  return (
    <ScrollView style={{ backgroundColor: theme.surface }} contentContainerStyle={[styles.screen, {
      paddingTop: insets.top + spacing.gutterLg, paddingBottom: insets.bottom + spacing.gutterXl,
      paddingLeft: insets.left + spacing.pageMargin, paddingRight: insets.right + spacing.pageMargin,
    }]}>
      <OnboardingBack disabled={busy} onPress={() => router.canGoBack() ? router.back() : router.replace('/onboarding')} />

      <View style={styles.hero}>
        <View style={[styles.glyph, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>
          <OnboardingIcon name="mark" color={theme.onSurface} />
        </View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[typography.headlineLg, { color: theme.onSurface }]}>Sync your cinema.</Text>
          <Text style={[typography.bodyMd, muted]}>
            Sign in with Google to back up your Watchlist and Watched history across devices. Your API keys always stay strictly local.
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {error && <Text accessibilityRole="alert" style={[typography.bodyMd, muted]}>{error}</Text>}
        <OnboardingPrimary label={busy ? 'Signing in…' : 'Continue with Google'} busy={busy}
          icon={<OnboardingIcon name="google" color={theme.onPrimary} />}
          onPress={() => { if (user) router.push('/onboarding/api-keys'); else void signInWithGoogle(); }} />
        <View style={styles.guest}>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }}
            hitSlop={spacing.gutterSm} onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              router.push('/onboarding/api-keys');
            }}>
            <Text style={[typography.labelMd, muted]}>Continue without an account</Text>
          </Pressable>
          <Text style={[typography.labelSm, muted]}>Stored locally on this device only</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, gap: spacing.gutterXl },
  hero: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.gutterXl, gap: spacing.gutterLg },
  glyph: {
    alignSelf: 'flex-start', padding: spacing.gutterLg + elevation.borderWidth,
    borderRadius: radius.lg, borderWidth: elevation.borderWidth,
  },
  copy: { gap: spacing.gutterSm },
  actions: { gap: spacing.gutterMd },
  guest: { alignItems: 'center', gap: spacing.gutterSm, paddingTop: spacing.gutterSm },
});
