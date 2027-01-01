import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

const schema = `
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS library_items (
    media_type TEXT NOT NULL,
    tmdb_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    is_liked INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    release_year TEXT,
    backdrop_path TEXT,
    poster_path TEXT,
    vote_average REAL,
    updated_at INTEGER NOT NULL,
    watched_at INTEGER,
    status_changed_at INTEGER NOT NULL,
    PRIMARY KEY (media_type, tmdb_id)
  );

  CREATE INDEX IF NOT EXISTS library_status_order ON library_items (status, status_changed_at DESC);

  CREATE TABLE IF NOT EXISTS library_sync_outbox (
    media_type TEXT NOT NULL,
    tmdb_id INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY (media_type, tmdb_id)
  );

  CREATE TABLE IF NOT EXISTS omdb_title_cache (
    imdb_id TEXT PRIMARY KEY,
    rating_x10 INTEGER NOT NULL,
    votes INTEGER,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS omdb_season_cache (
    imdb_id TEXT NOT NULL,
    season_number INTEGER NOT NULL,
    ratings_blob BLOB NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (imdb_id, season_number)
  );

  CREATE TABLE IF NOT EXISTS series_graph_season_cache (
    tmdb_id INTEGER NOT NULL,
    season_number INTEGER NOT NULL,
    ratings_blob BLOB NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (tmdb_id, season_number)
  );
`;

const connections = new Map<string, Promise<SQLite.SQLiteDatabase>>();
let writes: Promise<unknown> = Promise.resolve();
let ratingCacheVersion = 0;

export function getDatabase(uid?: string | null): Promise<SQLite.SQLiteDatabase> {
  const name = uid ? `mark-library-${encodeURIComponent(uid)}.db` : 'mark.db';
  const existing = connections.get(name);
  if (existing) return existing;
  const connection = (async () => {
    const db = Platform.OS === 'web'
      ? await SQLite.openDatabaseAsync(name)
      : SQLite.openDatabaseSync(name);
    try {
      await db.execAsync(schema);
      return db;
    } catch (error) {
      await db.closeAsync().catch(() => {});
      throw error;
    }
  })().catch((error: unknown) => {
    connections.delete(name);
    throw error;
  });
  connections.set(name, connection);
  return connection;
}

export function writeDatabase<T>(write: (db: SQLite.SQLiteDatabase) => Promise<T>, uid?: string | null): Promise<T> {
  const result = writes.then(async () => write(await getDatabase(uid)));
  writes = result.catch(() => {});
  return result;
}

export function getRatingCacheVersion() { return ratingCacheVersion; }

export async function getRatingCacheSizeBytes(): Promise<number> {
  const db = await getDatabase();
  // Payload bytes plus estimated SQLite row and index overhead.
  const row = await db.getFirstAsync<{ bytes: number }>(`
    SELECT
      COALESCE((SELECT SUM(2 * LENGTH(imdb_id) + 25) FROM omdb_title_cache), 0) +
      COALESCE((SELECT SUM(LENGTH(ratings_blob) + 2 * LENGTH(imdb_id) + 28) FROM omdb_season_cache), 0) +
      COALESCE((SELECT SUM(LENGTH(ratings_blob) + 32) FROM series_graph_season_cache), 0) AS bytes
  `);
  return row?.bytes ?? 0;
}

export function clearRatingCache(): Promise<void> {
  ratingCacheVersion++;
  return writeDatabase(async (db) => {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM omdb_title_cache');
      await db.runAsync('DELETE FROM omdb_season_cache');
      await db.runAsync('DELETE FROM series_graph_season_cache');
    });
  });
}
