import { Redirect } from 'expo-router';

import { ImportLibraryView } from '@/components/ImportLibraryView';
import { useSettings } from '@/context/SettingsContext';

export default function OnboardingImportScreen() {
  const { tmdbToken } = useSettings();
  if (!tmdbToken) return <Redirect href="/onboarding/api-keys" />;
  return <ImportLibraryView mode="onboarding" />;
}
