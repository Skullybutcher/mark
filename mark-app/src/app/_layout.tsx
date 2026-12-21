import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as RouterThemeProvider, useRootNavigationState, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError } from '@/lib/api';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SettingsProvider, useSettings } from '@/context/SettingsContext';
import { ThemeProvider, useThemeContext } from '@/context/ThemeContext';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (attempt, error) => attempt < 1 && (!(error instanceof ApiError) || error.status >= 500),
    },
  },
});

function AppNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { theme } = useThemeContext();
  const auth = useAuth();
  const { loading, onboardingLoaded, hasCompletedOnboarding } = useSettings();
  const navigationReady = !!useRootNavigationState()?.key;
  const [segment] = useSegments();
  const ready = fontsReady && !auth.loading && !loading && onboardingLoaded;
  const onOnboarding = segment === 'onboarding';

  useEffect(() => {
    if (ready && navigationReady && onOnboarding !== hasCompletedOnboarding) {
      SplashScreen.hide();
    }
  }, [ready, navigationReady, onOnboarding, hasCompletedOnboarding]);

  if (!ready) return null;

  return (
    <RouterThemeProvider value={theme.mode === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={hasCompletedOnboarding} redirectTo="onboarding">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="search" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="import" />
          <Stack.Screen name="media/[type]/[id]" />
        </Stack.Protected>
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      </Stack>
    </RouterThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <SettingsProvider>
              <AppNavigator fontsReady={fontsLoaded || !!fontError} />
            </SettingsProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
