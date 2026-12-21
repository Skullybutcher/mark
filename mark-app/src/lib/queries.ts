import {
  useInfiniteQuery, useIsMutating, useMutation, useQuery, useQueryClient,
  type InfiniteData, type QueryKey,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import type { LibraryCard, LibraryFilters, LibraryPage, MediaCard, MediaDetail, MediaPage, MediaPatch, MediaType, UserState } from '@/types/api';
import { libraryKey, listLibrary, removeWatchlistTitles, snapshotFromCard, updateLibraryState, type WatchlistTitle } from './library';
import { loadHome, loadMediaDetail, loadSeriesEpisodes, loadTrailer, searchMedia } from './media';

export const mediaKey = libraryKey;
const nextPage = (page: { page: number; has_more: boolean }) => page.has_more && page.page < 500 ? page.page + 1 : undefined;

export function useHomeFeed(type: MediaType) {
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;
  return useInfiniteQuery({
    queryKey: ['home', type, uid], initialPageParam: 1,
    enabled: !loading,
    queryFn: ({ pageParam }) => loadHome(type, pageParam, uid),
    getNextPageParam: nextPage,
  });
}

export function useSearchMedia(query: string) {
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;
  const normalized = query.trim();
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(normalized), 300);
    return () => clearTimeout(timeout);
  }, [normalized]);
  const result = useQuery({
    queryKey: ['search', debounced, uid],
    queryFn: () => searchMedia(debounced, uid),
    enabled: !loading && !!debounced && debounced === normalized,
  });
  return { ...result, isDebouncing: !!normalized && debounced !== normalized, isCurrent: !!normalized && debounced === normalized };
}

export function useMediaDetail(type: MediaType | undefined, id: number) {
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;
  return useQuery({
    queryKey: ['mediaDetail', type, id, uid],
    enabled: !loading && !!type && Number.isSafeInteger(id) && id > 0,
    queryFn: () => {
      if (!type) throw new Error('Invalid media type');
      return loadMediaDetail(type, id, uid);
    },
  });
}

export function useSeriesEpisodes(id: number, enabled: boolean) {
  return useQuery({
    queryKey: ['seriesEpisodes', id],
    enabled: enabled && Number.isSafeInteger(id) && id > 0,
    queryFn: () => loadSeriesEpisodes(id),
  });
}

export const fetchMediaTrailer = loadTrailer;

export function useLibrary(filters: LibraryFilters) {
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;
  return useInfiniteQuery({
    queryKey: ['library', filters, uid], initialPageParam: 1,
    enabled: !loading,
    queryFn: ({ pageParam }) => listLibrary({ ...filters, page: pageParam }, uid),
    getNextPageParam: nextPage,
  });
}

export function useLibraryByType(filters: Omit<LibraryFilters, 'type'>) {
  const movie = useLibrary({ ...filters, type: 'movie' });
  const tv = useLibrary({ ...filters, type: 'tv' });
  return {
    movie,
    tv,
    counts: { movie: movie.data?.pages[0]?.total, tv: tv.data?.pages[0]?.total },
    refetch: () => { void movie.refetch(); void tv.refetch(); },
  };
}

type Update = { item: MediaCard; patch: MediaPatch; uid: string | null };
type Cached = MediaDetail | MediaPage | InfiniteData<MediaPage | LibraryPage>;
const updateKey = ['updateMediaState'];
const families = new Set(['home', 'search', 'mediaDetail', 'library']);
const affectsMedia = (uid: string | null) => ({ queryKey }: { queryKey: QueryKey }) =>
  families.has(String(queryKey[0])) && queryKey.at(-1) === uid;

function updateCache(data: Cached, key: QueryKey, item: MediaCard, user: UserState): Cached {
  const matches = (card: MediaCard) => mediaKey(card) === mediaKey(item);
  const apply = <T extends MediaCard>(card: T): T => matches(card) ? { ...card, user } : card;

  if ('tmdb_id' in data) return apply(data);
  if ('items' in data) return { ...data, items: data.items.map(apply) };
  if (key[0] !== 'library') {
    const feed = data as InfiniteData<MediaPage>;
    return { ...feed, pages: feed.pages.map((page) => ({ ...page, items: page.items.map(apply) })) };
  }

  const library = data as InfiniteData<LibraryPage>;
  const filters = key[1] as LibraryFilters;
  const includes = (state: UserState) =>
    (!filters.type || filters.type === item.media_type) &&
    (filters.status === 'any' ? state.status !== 'none' || state.is_liked : filters.status === state.status) &&
    (filters.liked === undefined || filters.liked === state.is_liked);
  const wasIncluded = includes(item.user);
  const isIncluded = includes(user);
  const exists = library.pages.some((page) => page.items.some(matches));
  const difference = Number(isIncluded) - Number(wasIncluded);
  const entry: LibraryCard = {
    tmdb_id: item.tmdb_id, media_type: item.media_type, title: item.title, release_year: item.release_year,
    backdrop_url: item.backdrop_url, poster_url: item.poster_url, vote_average: item.vote_average, user,
    watched_at: null, updated_at: new Date().toISOString(),
  };
  return {
    ...library,
    pages: library.pages.map((page, index) => ({
      ...page,
      total: Math.max(0, page.total + difference),
      items: isIncluded
        ? (index === 0 && !wasIncluded && !exists ? [entry, ...page.items] : page.items.map(apply))
        : page.items.filter((card) => !matches(card)),
    })),
  };
}

export function useUpdateMediaState() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const client = useQueryClient();
  const isSaving = useIsMutating({ mutationKey: updateKey }) > 0;

  const mutation = useMutation({
    mutationKey: updateKey,
    mutationFn: ({ item, patch, uid }: Update) =>
      updateLibraryState(item.media_type, item.tmdb_id, patch, snapshotFromCard(item), uid),
    onMutate: async ({ item, patch, uid }) => {
      await client.cancelQueries({ predicate: affectsMedia(uid) });
      const previous = client.getQueriesData<Cached>({ predicate: affectsMedia(uid) });
      const user = { ...item.user, ...patch };
      for (const [key, data] of previous) {
        if (data) client.setQueryData(key, updateCache(data, key, item, user));
      }
      return previous;
    },
    onError: (_error, _variables, previous) => {
      for (const [key, data] of previous ?? []) {
        if (data) client.setQueryData(key, data);
      }
    },
    onSettled: (_result, _error, { uid }) => client.invalidateQueries({ predicate: affectsMedia(uid) }),
  });

  function update(item: MediaCard, patch: MediaPatch) {
    // Keep optimistic snapshots isolated across screens and rapid taps.
    if (client.isMutating({ mutationKey: updateKey }) === 0) mutation.mutate({ item, patch, uid });
  }

  return {
    isSaving,
    error: mutation.variables?.uid === uid ? mutation.error : null,
    update,
    retry: () => {
      if (!mutation.variables || mutation.variables.uid !== uid) return;
      const { item, patch } = mutation.variables;
      const latest = client.getQueryData<MediaDetail>(['mediaDetail', item.media_type, item.tmdb_id, uid]);
      update(latest ?? item, patch);
    },
  };
}

export function useRemoveWatchlistTitles(uid: string | null) {
  const client = useQueryClient();
  const filters = { predicate: affectsMedia(uid) };
  return useMutation({
    mutationKey: updateKey,
    mutationFn: (titles: readonly WatchlistTitle[]) => removeWatchlistTitles(titles, uid),
    onMutate: () => client.cancelQueries(filters),
    onSuccess: () => client.invalidateQueries(filters),
  });
}
