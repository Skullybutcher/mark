import type { SQLiteDatabase } from 'expo-sqlite';
import type { LibraryCard, LibraryFilters, LibraryPage, MediaCard, MediaPatch, MediaType, PutResult, Snapshot, UserState, WatchStatus } from '@/types/api';
import { getDatabase, writeDatabase } from './db';
import { ImageUrls } from './tmdb/images';
import { cardFromSnapshot } from './tmdb/mappers';

type EntryState = UserState & { watched_at: number | null; status_changed_at: number };
export type CloudLibraryItem = Snapshot & UserState & {
  media_type: MediaType;
  tmdb_id: number;
  updated_at: number;
};

type Row = Snapshot & Omit<EntryState, 'is_liked'> & {
  media_type: MediaType;
  tmdb_id: number;
  is_liked: number;
  updated_at: number;
};

const imageUrls = new ImageUrls();
const listeners = new Set<(uid: string) => void>();

export function subscribeToLibraryWrites(listener: (uid: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const iso = (timestamp: number) => new Date(timestamp).toISOString();
export const libraryKey = (item: Pick<MediaCard, 'media_type' | 'tmdb_id'>) => `${item.media_type}:${item.tmdb_id}`;

export function applyPatch(current: EntryState, patch: MediaPatch, now: number): EntryState {
  const status = patch.status ?? current.status;
  const changed = status !== current.status;
  return {
    status,
    is_liked: patch.is_liked ?? current.is_liked,
    watched_at: changed ? status === 'watched' ? now : null : current.watched_at,
    status_changed_at: changed ? now : current.status_changed_at,
  };
}

function imagePath(uri: string | null): string | null {
  if (!uri) return null;
  if (uri.startsWith('/')) return uri;
  try {
    return new URL(uri).pathname.match(/^\/t\/p\/[^/]+(\/.+)$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function snapshotFromCard(item: MediaCard): Snapshot {
  return {
    title: item.title,
    release_year: item.release_year,
    backdrop_path: imagePath(item.backdrop_url),
    poster_path: imagePath(item.poster_url),
    vote_average: item.vote_average,
  };
}

export async function getLibraryStates(items: readonly Pick<MediaCard, 'media_type' | 'tmdb_id'>[], uid?: string | null) {
  const states = new Map<string, UserState>();
  if (!items.length) return states;
  const db = await getDatabase(uid);
  for (const type of ['movie', 'tv'] as const) {
    const ids = [...new Set(items.filter((item) => item.media_type === type).map((item) => item.tmdb_id))];
    for (let start = 0; start < ids.length; start += 400) {
      const batch = ids.slice(start, start + 400);
      const rows = await db.getAllAsync<{ media_type: MediaType; tmdb_id: number; status: WatchStatus; is_liked: number }>(
        `SELECT media_type, tmdb_id, status, is_liked FROM library_items
         WHERE media_type = ? AND tmdb_id IN (${batch.map(() => '?').join(',')})`, type, ...batch,
      );
      for (const row of rows) states.set(libraryKey(row), { status: row.status, is_liked: !!row.is_liked });
    }
  }
  return states;
}

export function listLibrary(filters: LibraryFilters & { page?: number; limit?: number }, uid?: string | null): Promise<LibraryPage> {
  const { page = 1, limit = 20 } = filters;
  const predicates: string[] = [];
  const params: (string | number)[] = [];
  if (filters.status !== 'any') { predicates.push('status = ?'); params.push(filters.status); }
  if (filters.type) { predicates.push('media_type = ?'); params.push(filters.type); }
  if (filters.liked !== undefined) { predicates.push('is_liked = ?'); params.push(Number(filters.liked)); }
  const where = predicates.length ? ' WHERE ' + predicates.join(' AND ') : '';
  const ordering = filters.status === 'any' ? 'updated_at' : 'status_changed_at';

  return writeDatabase(async (db) => {
    const count = await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM library_items' + where, ...params);
    const rows = await db.getAllAsync<Row>(`
      SELECT * FROM library_items${where}
      ORDER BY ${ordering} DESC, media_type, tmdb_id LIMIT ? OFFSET ?
    `, ...params, limit, (page - 1) * limit);
    const total = count?.total ?? 0;
    const items: LibraryCard[] = rows.map((row) => ({
      ...cardFromSnapshot(row, row.media_type, row.tmdb_id, imageUrls, { status: row.status, is_liked: !!row.is_liked }),
      watched_at: row.watched_at === null ? null : iso(row.watched_at),
      updated_at: iso(row.updated_at),
    }));
    return { items, page, total, has_more: page * limit < total };
  }, uid);
}

type OutboxRow = { payload: string };

function cloudItem(row: Row): CloudLibraryItem {
  const { media_type, tmdb_id, status, is_liked, title, release_year, backdrop_path, poster_path, vote_average, updated_at } = row;
  return { media_type, tmdb_id, status, is_liked: !!is_liked, title, release_year, backdrop_path, poster_path, vote_average, updated_at };
}

function itemKey(item: CloudLibraryItem) { return libraryKey(item); }

function matchesCloud(row: Row, item: CloudLibraryItem) {
  const local = cloudItem(row);
  return (Object.keys(local) as (keyof CloudLibraryItem)[]).every((key) => local[key] === item[key]);
}

async function readItem(db: SQLiteDatabase, type: MediaType, id: number) {
  return db.getFirstAsync<Row>('SELECT * FROM library_items WHERE media_type = ? AND tmdb_id = ?', type, id);
}

async function storeItem(db: SQLiteDatabase, item: CloudLibraryItem, watchedAt: number | null, statusChangedAt: number) {
  if (item.status === 'none' && !item.is_liked) {
    await db.runAsync('DELETE FROM library_items WHERE media_type = ? AND tmdb_id = ?', item.media_type, item.tmdb_id);
    return;
  }

  await db.runAsync(`
    INSERT INTO library_items (media_type, tmdb_id, status, is_liked, title, release_year, backdrop_path,
      poster_path, vote_average, updated_at, watched_at, status_changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(media_type, tmdb_id) DO UPDATE SET status=excluded.status, is_liked=excluded.is_liked,
      title=excluded.title, release_year=excluded.release_year, backdrop_path=excluded.backdrop_path,
      poster_path=excluded.poster_path, vote_average=excluded.vote_average, updated_at=excluded.updated_at,
      watched_at=excluded.watched_at, status_changed_at=excluded.status_changed_at
  `, item.media_type, item.tmdb_id, item.status, Number(item.is_liked), item.title, item.release_year,
  item.backdrop_path, item.poster_path, item.vote_average, item.updated_at, watchedAt, statusChangedAt);
}

async function queueChange(db: SQLiteDatabase, item: CloudLibraryItem) {
  await db.runAsync(`
    INSERT INTO library_sync_outbox (media_type, tmdb_id, updated_at, payload) VALUES (?, ?, ?, ?)
    ON CONFLICT(media_type, tmdb_id) DO UPDATE SET updated_at=excluded.updated_at, payload=excluded.payload
  `, item.media_type, item.tmdb_id, item.updated_at, JSON.stringify(item));
}

async function writeLibraryState(
  db: SQLiteDatabase, type: MediaType, id: number, patch: MediaPatch, snapshot: Snapshot,
  row: Row | null, uid?: string | null,
): Promise<PutResult> {
  const pending = uid ? await db.getFirstAsync<{ updated_at: number }>(
    'SELECT updated_at FROM library_sync_outbox WHERE media_type = ? AND tmdb_id = ?', type, id,
  ) : null;
  const now = Math.max(Date.now(), (row?.updated_at ?? 0) + 1, (pending?.updated_at ?? 0) + 1);
  const current: EntryState = row
    ? { status: row.status, is_liked: !!row.is_liked, watched_at: row.watched_at, status_changed_at: row.status_changed_at }
    : { status: 'none', is_liked: false, watched_at: null, status_changed_at: now };
  const next = applyPatch(current, patch, now);
  const item: CloudLibraryItem = {
    media_type: type, tmdb_id: id, status: next.status, is_liked: next.is_liked,
    title: snapshot.title, release_year: snapshot.release_year,
    backdrop_path: snapshot.backdrop_path ?? row?.backdrop_path ?? null,
    poster_path: snapshot.poster_path ?? row?.poster_path ?? null,
    vote_average: snapshot.vote_average, updated_at: now,
  };
  await storeItem(db, item, next.watched_at, next.status_changed_at);
  if (uid) await queueChange(db, item);
  return {
    media_type: type, tmdb_id: id, status: next.status, is_liked: next.is_liked,
    watched_at: next.watched_at === null ? null : iso(next.watched_at), updated_at: iso(now),
  };
}

export async function updateLibraryState(
  type: MediaType, id: number, patch: MediaPatch, snapshot: Snapshot, uid?: string | null,
): Promise<PutResult> {
  const result = await writeDatabase(async (db) => {
    let result!: PutResult;
    await db.withTransactionAsync(async () => {
      const row = await readItem(db, type, id);
      result = await writeLibraryState(db, type, id, patch, snapshot, row, uid);
    });
    return result;
  }, uid);
  if (uid) for (const listener of listeners) listener(uid);
  return result;
}

export type WatchlistTitle = Pick<MediaCard, 'media_type' | 'tmdb_id'>;

export function getWatchlistTitles(uid: string | null) {
  return writeDatabase((db) => db.getAllAsync<WatchlistTitle>(
    "SELECT media_type, tmdb_id FROM library_items WHERE status = 'watchlist'",
  ), uid);
}

export async function removeWatchlistTitles(titles: readonly WatchlistTitle[], uid: string | null) {
  const removed = await writeDatabase(async (db) => {
    let count = 0;
    await db.withTransactionAsync(async () => {
      for (const { media_type, tmdb_id } of titles) {
        const row = await readItem(db, media_type, tmdb_id);
        if (row?.status !== 'watchlist') continue;
        // A selected title may have been marked watched before confirmation.
        await writeLibraryState(db, media_type, tmdb_id, { status: 'none' }, row, row, uid);
        count++;
      }
    });
    return count;
  }, uid);
  if (uid && removed) for (const listener of listeners) listener(uid);
  return removed;
}

export type LibraryImportItem = Pick<MediaCard, 'media_type' | 'tmdb_id'> & { snapshot: Snapshot };

export async function storeLibraryImport(
  items: readonly LibraryImportItem[],
  options: { targetStatus: 'watchlist' | 'watched'; skipExisting: boolean },
  uid: string | null,
  assertActive: () => void,
) {
  const written = await writeDatabase(async (db) => {
    let count = 0;
    const seen = new Set<string>();
    await db.withTransactionAsync(async () => {
      for (const item of items) {
        assertActive();
        const key = libraryKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
        const row = await readItem(db, item.media_type, item.tmdb_id);
        if (options.skipExisting && row) continue;
        await writeLibraryState(db, item.media_type, item.tmdb_id, { status: options.targetStatus }, item.snapshot, row, uid);
        count++;
      }
      assertActive();
    });
    return count;
  }, uid);
  // The existing sync worker uploads the durable outbox in batches of 400.
  if (uid && written) for (const listener of listeners) listener(uid);
  return written;
}

async function readOutbox(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<OutboxRow>('SELECT payload FROM library_sync_outbox ORDER BY updated_at');
  return rows.map(({ payload }) => JSON.parse(payload) as CloudLibraryItem);
}

export function getPendingLibraryWrites(uid: string) {
  return writeDatabase(readOutbox, uid);
}

export function acknowledgeLibraryWrites(uid: string, items: readonly CloudLibraryItem[]) {
  return writeDatabase(async (db) => {
    await db.withTransactionAsync(async () => {
      for (const item of items) {
        await db.runAsync('DELETE FROM library_sync_outbox WHERE media_type = ? AND tmdb_id = ? AND updated_at = ?',
          item.media_type, item.tmdb_id, item.updated_at);
      }
    });
  }, uid);
}

/** Move guest items into the first signed-in account, even while offline. */
export function importGuestLibrary(uid: string, isCurrent: () => boolean) {
  return writeDatabase(async (db) => {
    if (!isCurrent()) return false;
    const guest = await getDatabase();
    const rows = await guest.getAllAsync<Row>('SELECT * FROM library_items');
    if (!rows.length || !isCurrent()) return false;

    const pending = new Map((await readOutbox(db)).map((item) => [itemKey(item), item.updated_at]));
    await db.withTransactionAsync(async () => {
      for (const row of rows) {
        const current = await readItem(db, row.media_type, row.tmdb_id);
        if (row.updated_at <= Math.max(current?.updated_at ?? 0, pending.get(libraryKey(row)) ?? 0)) continue;
        const item = cloudItem(row);
        await storeItem(db, item, row.watched_at, row.status_changed_at);
        await queueChange(db, item);
      }
    });
    // The copy and its outbox entries are durable before guest rows are removed.
    await guest.execAsync('DELETE FROM library_items');
    return true;
  }, uid);
}

/** Reconcile only a complete server snapshot. Pending writes protect offline edits. */
export function reconcileCloudLibrary(uid: string, remoteItems: readonly CloudLibraryItem[]) {
  return writeDatabase(async (db) => {
    const local = await db.getAllAsync<Row>('SELECT * FROM library_items');
    const localByKey = new Map(local.map((item) => [libraryKey(item), item]));
    const pendingByKey = new Map((await readOutbox(db)).map((item) => [itemKey(item), item]));
    const serverKeys = new Set(remoteItems.map(itemKey));
    let changed = false;

    await db.withTransactionAsync(async () => {
      for (const item of remoteItems) {
        const key = itemKey(item);
        const pending = pendingByKey.get(key);
        if (pending && pending.updated_at > item.updated_at) continue;
        const row = localByKey.get(key);
        if (!row || (row.updated_at <= item.updated_at && !matchesCloud(row, item))) {
          const sameStatus = row?.status === item.status;
          const watchedAt = item.status === 'watched' ? (sameStatus ? row?.watched_at ?? item.updated_at : item.updated_at) : null;
          await storeItem(db, item, watchedAt, sameStatus ? row.status_changed_at : item.updated_at);
          changed = true;
        }
        if (pending) {
          await db.runAsync('DELETE FROM library_sync_outbox WHERE media_type = ? AND tmdb_id = ? AND updated_at = ?',
            item.media_type, item.tmdb_id, pending.updated_at);
        }
      }

      for (const row of local) {
        const key = libraryKey(row);
        if (serverKeys.has(key) || pendingByKey.has(key)) continue;
        await db.runAsync('DELETE FROM library_items WHERE media_type = ? AND tmdb_id = ?', row.media_type, row.tmdb_id);
        changed = true;
      }
    });
    return changed;
  }, uid);
}
