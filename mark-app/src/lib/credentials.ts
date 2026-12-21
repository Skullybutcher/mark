import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type Credential = 'tmdbToken' | 'omdbApiKey';

const keys: Record<Credential, string> = {
  tmdbToken: 'mark_tmdb_access_token',
  omdbApiKey: 'mark_omdb_api_key',
};
const webSession: Partial<Record<Credential, string | null>> = {};

export async function readCredential(kind: Credential): Promise<string | null> {
  return Platform.OS === 'web' ? webSession[kind] ?? null : SecureStore.getItemAsync(keys[kind]);
}

export async function writeCredential(kind: Credential, value: string | null): Promise<void> {
  if (Platform.OS === 'web') webSession[kind] = value;
  else if (value) await SecureStore.setItemAsync(keys[kind], value);
  else await SecureStore.deleteItemAsync(keys[kind]);
}

export async function getProviderKey(kind: Credential): Promise<string | null> {
  const local = await readCredential(kind);
  if (local) return local;
  if (!__DEV__) return null;
  const devFallback = kind === 'tmdbToken'
    ? process.env.EXPO_PUBLIC_TMDB_ACCESS_TOKEN
    : process.env.EXPO_PUBLIC_OMDB_API_KEY;
  return devFallback?.trim() || null;
}
