import { Redirect, Stack } from 'expo-router';

import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';

export const unstable_settings = { anchor: 'index' };

export default function OnboardingLayout() {
  const { theme } = useTheme();
  const { hasCompletedOnboarding } = useSettings();
  if (hasCompletedOnboarding) return <Redirect href="/(tabs)" />;

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: theme.surface } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="auth" />
      <Stack.Screen name="api-keys" />
      <Stack.Screen name="import" />
    </Stack>
  );
}
