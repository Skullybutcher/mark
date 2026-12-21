import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { readCredential, writeCredential, type Credential } from '@/lib/credentials';
import { clearRatingCache as clearStoredRatings } from '@/lib/db';
import { validateOmdbKey } from '@/lib/omdb';
import { validateTmdbToken } from '@/lib/tmdb/client';

export type EpisodeRatingsSource = 'tmdb' | 'imdb';
export type { Credential } from '@/lib/credentials';
export type LocalProfile = { name: string; email: string; photoUrl: string | null };

const preferenceKey = 'mark_episode_ratings_source';
const onboardingKey = 'mark_onboarding_completed';
const isWeb = Platform.OS === 'web';
type OnboardingErrors = Partial<Record<Credential, string>>;

type Settings = {
  episodeRatingsSource: EpisodeRatingsSource;
  setEpisodeRatingsSource: (source: EpisodeRatingsSource) => Promise<void>;
  tmdbToken: string | null;
  omdbApiKey: string | null;
  setCredential: (kind: Credential, value: string | null) => Promise<void>;
  hasCompletedOnboarding: boolean;
  onboardingLoaded: boolean;
  saveOnboardingKeys: (token: string, key: string) => Promise<OnboardingErrors | null>;
  finishOnboarding: () => Promise<void>;
  user: LocalProfile | null;
  signOut: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  authLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  syncError: string | null;
  clearRatingCache: () => Promise<{ cleared: boolean }>;
  loading: boolean;
  storageError: boolean;
};

const SettingsContext = createContext<Settings | null>(null);

export function maskCredential(value: string): string {
  if (value.length > 12) return `${value.slice(0, 8)}••••${value.slice(-4)}`;
  return value.length >= 6 ? `••••${value.slice(-4)}` : '••••••••';
}

async function validateCredential(kind: Credential, value: string | null) {
  const trimmed = value?.trim() ?? '';
  const next = (kind === 'tmdbToken'
    ? trimmed.replace(/^Bearer\s+/i, '').replace(/\s+/g, '')
    : trimmed) || null;
  if (value !== null && !next) throw new ApiError(400, 'invalid_key', 'Enter a key before saving.');
  if (next) {
    const valid = await (kind === 'tmdbToken' ? validateTmdbToken(next) : validateOmdbKey(next));
    if (!valid) throw new ApiError(400, 'invalid_key', kind === 'tmdbToken'
      ? 'TMDB rejected this token. Paste a valid API Read Access Token.'
      : 'OMDb rejected this key. Check it and try again.');
  }
  return next;
}

export function SettingsProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [episodeRatingsSource, updateSource] = useState<EpisodeRatingsSource>('tmdb');
  const [credentials, setCredentials] = useState<Record<Credential, string | null>>({ tmdbToken: null, omdbApiKey: null });
  const account = useAuth();
  const user: LocalProfile | null = account.user ? {
    name: account.user.displayName ?? account.user.email ?? 'Mark user',
    email: account.user.email ?? '',
    photoUrl: account.user.photoURL,
  } : null;
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState(false);
  const [hasCompletedOnboarding, setCompletedOnboarding] = useState(false);
  const [onboardingLoaded, setOnboardingLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(onboardingKey)
      .then((saved) => { if (active) setCompletedOnboarding(saved === 'true'); })
      .catch(() => { if (active) setStorageError(true); })
      .finally(() => { if (active) setOnboardingLoaded(true); });

    async function load() {
      try {
        const [saved, tmdbToken, omdbApiKey] = await Promise.all([
          isWeb ? globalThis.localStorage?.getItem(preferenceKey) : SecureStore.getItemAsync(preferenceKey),
          readCredential('tmdbToken'),
          readCredential('omdbApiKey'),
        ]);
        if (active) {
          if (saved === 'imdb') updateSource(saved);
          setCredentials({ tmdbToken, omdbApiKey });
        }
      } catch {
        if (active) setStorageError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function setEpisodeRatingsSource(source: EpisodeRatingsSource) {
    if (isWeb) globalThis.localStorage?.setItem(preferenceKey, source);
    else await SecureStore.setItemAsync(preferenceKey, source);
    updateSource(source);
  }

  async function setCredential(kind: Credential, value: string | null) {
    const next = await validateCredential(kind, value);
    await writeCredential(kind, next);
    const affected = kind === 'tmdbToken'
      ? ['home', 'search', 'mediaDetail', 'seriesEpisodes']
      : ['mediaDetail', 'seriesEpisodes'];
    const filters = { predicate: (query: { queryKey: readonly unknown[] }) => affected.includes(String(query.queryKey[0])) };
    await queryClient.cancelQueries(filters);
    void queryClient.invalidateQueries(filters);
    setCredentials((previous) => ({ ...previous, [kind]: next }));
  }

  async function saveOnboardingKeys(token: string, key: string): Promise<OnboardingErrors | null> {
    const [tmdb, omdb] = await Promise.allSettled([
      validateCredential('tmdbToken', token),
      validateCredential('omdbApiKey', key.trim() || null),
    ]);
    if (tmdb.status === 'rejected' || omdb.status === 'rejected') {
      const errors: OnboardingErrors = {};
      if (tmdb.status === 'rejected') errors.tmdbToken = tmdb.reason instanceof ApiError
        ? tmdb.reason.message : 'Could not verify the TMDB token. Try again.';
      if (omdb.status === 'rejected') errors.omdbApiKey = omdb.reason instanceof ApiError
        ? omdb.reason.message : 'Could not verify the OMDb key. Try again.';
      return errors;
    }

    await writeCredential('tmdbToken', tmdb.value);
    setCredentials((previous) => ({ ...previous, tmdbToken: tmdb.value }));
    await writeCredential('omdbApiKey', omdb.value);
    setCredentials((previous) => ({ ...previous, omdbApiKey: omdb.value }));
    await queryClient.invalidateQueries();
    return null;
  }

  async function finishOnboarding() {
    await AsyncStorage.setItem(onboardingKey, 'true');
    setCompletedOnboarding(true);
  }

  return (
    <SettingsContext.Provider value={{
      episodeRatingsSource,
      setEpisodeRatingsSource,
      ...credentials,
      setCredential,
      hasCompletedOnboarding,
      onboardingLoaded,
      saveOnboardingKeys,
      finishOnboarding,
      user,
      signOut: account.signOut,
      signInWithGoogle: account.signInWithGoogle,
      authLoading: account.loading,
      authBusy: account.busy,
      authError: account.error,
      syncError: account.syncError,
      clearRatingCache: async () => {
        await clearStoredRatings();
        await queryClient.invalidateQueries({ queryKey: ['ratingCacheSize'] });
        return { cleared: true };
      },
      loading,
      storageError,
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error('useSettings must be used inside SettingsProvider');
  return settings;
}
