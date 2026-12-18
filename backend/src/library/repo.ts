import crypto from "node:crypto";
import type { DB } from "../db.js";
import type { MediaType, Snapshot, UserState, WatchStatus } from "../types.js";
import type { EntryState } from "./state.js";

export interface LibraryRow extends Snapshot {
  id: string;
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
  status: WatchStatus;
  is_liked: 0 | 1;
  created_at: string;
  updated_at: string;
  status_changed_at: string;
  watched_at: string | null;
}

export interface ListFilter {
  status: "watchlist" | "watched" | "any";
  type?: MediaType;
  liked?: boolean;
  page: number;
  limit: number;
}

export const stateKey = (type: MediaType, id: number) => `${type}:${id}`;

export class LibraryRepo {
  constructor(private db: DB) {}

  get(userId: string, type: MediaType, id: number): LibraryRow | undefined {
    return this.db
      .prepare("SELECT * FROM library_entries WHERE user_id=? AND media_type=? AND tmdb_id=?")
      .get(userId, type, id) as LibraryRow | undefined;
  }

  /** Batch lookup used to merge user state into home/search/detail payloads. */
  getStates(userId: string, items: { media_type: MediaType; tmdb_id: number }[]): Map<string, UserState> {
    const out = new Map<string, UserState>();
    for (const type of ["movie", "tv"] as const) {
      const ids = items.filter((i) => i.media_type === type).map((i) => i.tmdb_id);
      if (!ids.length) continue;
      const rows = this.db
        .prepare(
          `SELECT tmdb_id, status, is_liked FROM library_entries
           WHERE user_id=? AND media_type=? AND tmdb_id IN (${ids.map(() => "?").join(",")})`,
        )
        .all(userId, type, ...ids) as Pick<LibraryRow, "tmdb_id" | "status" | "is_liked">[];
      for (const r of rows) out.set(stateKey(type, r.tmdb_id), { status: r.status, is_liked: !!r.is_liked });
    }
    return out;
  }

  upsert(userId: string, type: MediaType, id: number, s: EntryState, snap: Snapshot, now: string) {
    this.db
      .prepare(
        `INSERT INTO library_entries
           (id, user_id, tmdb_id, media_type, status, is_liked, title, release_year, backdrop_path,
            poster_path, vote_average, created_at, updated_at, status_changed_at, watched_at)
         VALUES (@id, @user_id, @tmdb_id, @media_type, @status, @is_liked, @title, @release_year,
                 @backdrop_path, @poster_path, @vote_average, @now, @now, @status_changed_at, @watched_at)
         ON CONFLICT (user_id, media_type, tmdb_id) DO UPDATE SET
           status=excluded.status, is_liked=excluded.is_liked, title=excluded.title,
           release_year=excluded.release_year, backdrop_path=excluded.backdrop_path,
           poster_path=excluded.poster_path, vote_average=excluded.vote_average,
           updated_at=excluded.updated_at, status_changed_at=excluded.status_changed_at,
           watched_at=excluded.watched_at`,
      )
      .run({
        id: crypto.randomUUID(),
        user_id: userId,
        tmdb_id: id,
        media_type: type,
        status: s.status,
        is_liked: s.is_liked ? 1 : 0,
        ...snap,
        now,
        status_changed_at: s.status_changed_at,
        watched_at: s.watched_at,
      });
  }

  /** Keep stored banner/title fresh when the detail screen is opened (no state change). */
  refreshSnapshot(userId: string, type: MediaType, id: number, snap: Snapshot) {
    this.db
      .prepare(
        `UPDATE library_entries SET title=@title, release_year=@release_year, backdrop_path=@backdrop_path,
           poster_path=@poster_path, vote_average=@vote_average
         WHERE user_id=@user_id AND media_type=@type AND tmdb_id=@id`,
      )
      .run({ ...snap, user_id: userId, type, id });
  }

  delete(userId: string, type: MediaType, id: number) {
    this.db
      .prepare("DELETE FROM library_entries WHERE user_id=? AND media_type=? AND tmdb_id=?")
      .run(userId, type, id);
  }

  list(userId: string, f: ListFilter): { rows: LibraryRow[]; total: number } {
    const where = ["user_id = @user_id"];
    const params: Record<string, unknown> = { user_id: userId };
    if (f.status !== "any") {
      where.push("status = @status");
      params.status = f.status;
    }
    if (f.type) {
      where.push("media_type = @type");
      params.type = f.type;
    }
    if (f.liked) where.push("is_liked = 1");
    const w = where.join(" AND ");
    // "any" (e.g. Liked view) orders by last touch; real lists by when status last changed.
    const order = f.status === "any" ? "updated_at DESC" : "status_changed_at DESC";

    const total = (this.db.prepare(`SELECT COUNT(*) AS n FROM library_entries WHERE ${w}`).get(params) as { n: number }).n;
    const rows = this.db
      .prepare(`SELECT * FROM library_entries WHERE ${w} ORDER BY ${order}, id LIMIT @limit OFFSET @offset`)
      .all({ ...params, limit: f.limit, offset: (f.page - 1) * f.limit }) as LibraryRow[];
    return { rows, total };
  }

  createUser(id: string, now: string) {
    this.db.prepare("INSERT INTO users (id, created_at) VALUES (?, ?)").run(id, now);
  }
}
