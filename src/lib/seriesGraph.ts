import { fetchWithTimeout } from './api';
import { getDatabase, getRatingCacheVersion, writeDatabase } from './db';

type SeasonRatings = Map<number, Uint8Array>;
type Episode = {
  tmdb_season_number?: number;
  tmdb_episode_number?: number;
  imdb_rating?: number;
};
const pending = new Map<string, Promise<SeasonRatings>>();
const ttlMs = 12 * 60 * 60 * 1000;

async function load(id: number, version: number): Promise<SeasonRatings> {
  const cached = await getDatabase().then(db => db.getAllAsync<{
    season_number: number;
    ratings_blob: Uint8Array;
  }>(
    'SELECT season_number, ratings_blob FROM series_graph_season_cache WHERE tmdb_id = ? AND expires_at > ?',
    id, Date.now(),
  )).catch(() => []);
  if (cached.length && version === getRatingCacheVersion()) {
    return new Map(cached.map(row => [row.season_number, row.ratings_blob]));
  }

  const response = await fetchWithTimeout(
    `https://seriesgraph.com/api/shows/${id}/season-ratings`,
    { redirect: 'error' }, 3500,
  );
  if (!response.ok) return new Map();
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) return new Map();
  const scores = new Map<number, Map<number, number>>();
  for (const group of payload) {
    if (!Array.isArray(group?.episodes)) continue;
    for (const item of group.episodes as (Episode | null)[]) {
      const season = item?.tmdb_season_number;
      const episode = item?.tmdb_episode_number;
      const rating = item?.imdb_rating;
      if (typeof season !== 'number' || !Number.isSafeInteger(season) || season < 1 ||
          typeof episode !== 'number' || !Number.isSafeInteger(episode) || episode < 1 || episode > 10_000 ||
          typeof rating !== 'number' || !Number.isFinite(rating) || rating < 1 || rating > 10) continue;
      const entries = scores.get(season) ?? new Map<number, number>();
      entries.set(episode, Math.round(rating * 10));
      scores.set(season, entries);
    }
  }

  const ratings: SeasonRatings = new Map();
  for (const [season, entries] of scores) {
    const bytes = new Uint8Array(Math.max(...entries.keys()));
    for (const [episode, rating] of entries) bytes[episode - 1] = rating;
    ratings.set(season, bytes);
  }
  if (ratings.size) {
    await writeDatabase(async db => {
      if (version !== getRatingCacheVersion()) return;
      const expires = Date.now() + ttlMs;
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM series_graph_season_cache WHERE tmdb_id = ?', id);
        for (const [season, bytes] of ratings) {
          await db.runAsync(
            'INSERT INTO series_graph_season_cache (tmdb_id, season_number, ratings_blob, expires_at) VALUES (?, ?, ?, ?)',
            id, season, bytes, expires,
          );
        }
      });
    }).catch(() => {});
  }
  return ratings;
}

export function getPublicEpisodeRatings(id: number): Promise<SeasonRatings> {
  const version = getRatingCacheVersion();
  const key = `${version}:${id}`;
  const existing = pending.get(key);
  if (existing) return existing;
  const request = load(id, version).catch(() => new Map<number, Uint8Array>())
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}
