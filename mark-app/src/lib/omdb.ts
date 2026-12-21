import { ApiError, fetchWithTimeout } from './api';
import { getProviderKey } from './credentials';
import { getDatabase, getRatingCacheVersion, writeDatabase } from './db';

type TitleRating = { imdb_rating: number | null; imdb_votes: number | null };
type TitleRow = { rating_x10: number; votes: number | null };
type SeasonRow = { ratings_blob: Uint8Array };
type OmdbResponse = {
  Response?: string;
  Error?: string;
  imdbRating?: string;
  imdbVotes?: string;
  Episodes?: { Episode?: string; imdbRating?: string }[];
};

const now = () => Math.floor(Date.now() / 1000);

export function encodeRating(value: string | undefined): number {
  const score = Number.parseFloat(value ?? '');
  return Number.isNaN(score) || score <= 0 ? 0 : Math.min(100, Math.max(1, Math.round(score * 10)));
}

export function decodeRating(byte: number): number | null {
  return byte === 0 ? null : byte / 10;
}

function pack(episodes: NonNullable<OmdbResponse['Episodes']>): Uint8Array {
  const entries = episodes.map((episode) => ({
    number: Number(episode?.Episode), rating: encodeRating(episode?.imdbRating),
  })).filter(({ number }) => Number.isSafeInteger(number) && number > 0 && number <= 10_000);
  const bytes = new Uint8Array(entries.reduce((last, entry) => Math.max(last, entry.number), 0));
  for (const entry of entries) bytes[entry.number - 1] = entry.rating;
  return bytes;
}

function unpack(bytes: Uint8Array): Map<number, number | null> {
  const ratings = new Map<number, number | null>();
  bytes.forEach((byte, index) => ratings.set(index + 1, decodeRating(byte)));
  return ratings;
}

function parseVotes(value?: string): number | null {
  const count = typeof value === 'string' ? value.replaceAll(',', '').trim() : '';
  return /^\d+$/.test(count) && Number.isSafeInteger(Number(count)) ? Number(count) : null;
}

function urlFor(key: string, id: string, season?: number): string {
  const url = new URL('https://www.omdbapi.com/');
  url.searchParams.set('i', id);
  if (season !== undefined) url.searchParams.set('Season', String(season));
  url.searchParams.set('apikey', key);
  return url.toString();
}

export async function validateOmdbKey(key: string): Promise<boolean> {
  let response: Response;
  try {
    response = await fetchWithTimeout(urlFor(key, 'tt0137523'));
  } catch {
    throw new ApiError(504, 'omdb_unavailable', 'Could not reach OMDb to verify the key. Try again.');
  }
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new ApiError(response.status, 'omdb_unavailable', 'OMDb could not verify the key. Try again.');
  const data = await response.json() as OmdbResponse;
  if (/limit/i.test(data.Error ?? '')) throw new ApiError(429, 'omdb_rate_limit', 'OMDb’s request limit was reached. Try again later.');
  return data.Response === 'True';
}

class OmdbClient {
  private titles = new Map<string, Promise<TitleRating | null>>();
  private seasons = new Map<string, Promise<Map<number, number | null> | null>>();
  private active = 0;
  private queue: (() => void)[] = [];
  private blockedUntil = 0;

  constructor(private key: string) {}

  private async request(imdbId: string, season?: number): Promise<OmdbResponse | null> {
    if (this.blockedUntil > now()) return null;
    if (this.active < 4) this.active++;
    else await new Promise<void>((resolve) => this.queue.push(resolve));
    try {
      if (this.blockedUntil > now()) return null;
      const response = await fetchWithTimeout(urlFor(this.key, imdbId, season), {}, 3500);
      if ([401, 403, 429].includes(response.status)) this.blockedUntil = now() + 300;
      if (!response.ok) return null;
      const data = await response.json() as OmdbResponse;
      if (data.Response === 'True') return data;
      if (/limit|invalid api key/i.test(data.Error ?? '')) this.blockedUntil = now() + 300;
      return null;
    } catch {
      return null;
    } finally {
      const next = this.queue.shift();
      if (next) next();
      else this.active--;
    }
  }

  async getTitleRating(id: string, ttlSeconds: number): Promise<TitleRating | null> {
    const version = getRatingCacheVersion();
    const db = await getDatabase();
    const row = await db.getFirstAsync<TitleRow>(
      'SELECT rating_x10, votes FROM omdb_title_cache WHERE imdb_id = ? AND expires_at > ?', id, now(),
    );
    if (row && version === getRatingCacheVersion()) return { imdb_rating: decodeRating(row.rating_x10), imdb_votes: row.votes };
    const scope = `${version}:${id}`;
    const pending = this.titles.get(scope);
    if (pending) return pending;

    const load = this.request(id).then(async (data) => {
      if (!data) return null;
      const rating = encodeRating(data.imdbRating);
      const votes = parseVotes(data.imdbVotes);
      await writeDatabase(async (db) => {
        if (version !== getRatingCacheVersion()) return;
        await db.runAsync(`
          INSERT INTO omdb_title_cache (imdb_id, rating_x10, votes, expires_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(imdb_id) DO UPDATE SET rating_x10=excluded.rating_x10, votes=excluded.votes, expires_at=excluded.expires_at
        `, id, rating, votes, now() + ttlSeconds);
      });
      return { imdb_rating: decodeRating(rating), imdb_votes: votes };
    }).finally(() => this.titles.delete(scope));
    this.titles.set(scope, load);
    return load;
  }

  async getSeasonRatings(id: string, season: number, ttlSeconds: number): Promise<Map<number, number | null> | null> {
    const version = getRatingCacheVersion();
    const db = await getDatabase();
    const row = await db.getFirstAsync<SeasonRow>(
      'SELECT ratings_blob FROM omdb_season_cache WHERE imdb_id = ? AND season_number = ? AND expires_at > ?', id, season, now(),
    );
    if (row && version === getRatingCacheVersion()) return unpack(row.ratings_blob);
    const scope = `${version}:${id}:${season}`;
    const pending = this.seasons.get(scope);
    if (pending) return pending;

    const load = this.request(id, season).then(async (data) => {
      if (!Array.isArray(data?.Episodes)) return null;
      const blob = pack(data.Episodes);
      await writeDatabase(async (db) => {
        if (version !== getRatingCacheVersion()) return;
        await db.runAsync(`
          INSERT INTO omdb_season_cache (imdb_id, season_number, ratings_blob, expires_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(imdb_id, season_number) DO UPDATE SET ratings_blob=excluded.ratings_blob, expires_at=excluded.expires_at
        `, id, season, blob, now() + ttlSeconds);
      });
      return unpack(blob);
    }).finally(() => this.seasons.delete(scope));
    this.seasons.set(scope, load);
    return load;
  }
}

let scope: { key: string; client: OmdbClient } | undefined;

async function activeClient(): Promise<OmdbClient | null> {
  const key = await getProviderKey('omdbApiKey');
  if (!key) {
    scope = undefined;
    return null;
  }
  if (scope?.key !== key) scope = { key, client: new OmdbClient(key) };
  return scope.client;
}

export async function getTitleRating(id: string, ttlSeconds: number): Promise<TitleRating | null> {
  try {
    return await (await activeClient())?.getTitleRating(id, ttlSeconds) ?? null;
  } catch {
    return null;
  }
}

export async function getSeasonRatings(id: string, season: number, ttlSeconds: number): Promise<Map<number, number | null> | null> {
  try {
    return await (await activeClient())?.getSeasonRatings(id, season, ttlSeconds) ?? null;
  } catch {
    return null;
  }
}
