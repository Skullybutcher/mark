import type { MediaType } from "../types.js";
import type { TmdbService } from "../tmdb/service.js";
import { LibraryRepo, type LibraryRow } from "./repo.js";
import { applyPatch, emptyState, isEmpty, type EntryState, type Patch } from "./state.js";
import type { DB } from "../db.js";

export interface PutResult {
  media_type: MediaType;
  tmdb_id: number;
  status: EntryState["status"];
  is_liked: boolean;
  watched_at: string | null;
  updated_at: string;
}

export class LibraryService {
  constructor(
    private db: DB,
    private repo: LibraryRepo,
    private tmdb: TmdbService,
    private clock: () => Date = () => new Date(),
  ) {}

  async put(userId: string, type: MediaType, id: number, patch: Patch): Promise<PutResult> {
    // Server is the source of truth for metadata: never trust a client-supplied snapshot.
    // Only hit TMDB when there is no row yet (detail is cached, so this is usually free).
    // Also validates the id, so junk ids can't create rows.
    const snapshot = this.repo.get(userId, type, id) ? undefined : await this.tmdb.snapshot(type, id);

    const now = this.clock().toISOString();
    const run = this.db.transaction((): PutResult => {
      const row = this.repo.get(userId, type, id);
      const cur: EntryState = row
        ? {
            status: row.status,
            is_liked: !!row.is_liked,
            watched_at: row.watched_at,
            status_changed_at: row.status_changed_at,
          }
        : emptyState(now);
      const next = applyPatch(cur, patch, now);

      if (isEmpty(next)) {
        if (row) this.repo.delete(userId, type, id);
        return { media_type: type, tmdb_id: id, status: "none", is_liked: false, watched_at: null, updated_at: now };
      }

      const snap = row ?? snapshot;
      if (!snap) throw new Error("snapshot missing"); // row deleted concurrently; caller can retry
      this.repo.upsert(userId, type, id, next, {
        title: snap.title,
        release_year: snap.release_year,
        backdrop_path: snap.backdrop_path,
        poster_path: snap.poster_path,
        vote_average: snap.vote_average,
      }, now);
      return {
        media_type: type,
        tmdb_id: id,
        status: next.status,
        is_liked: next.is_liked,
        watched_at: next.watched_at,
        updated_at: now,
      };
    });
    return run();
  }

  list(userId: string, f: Parameters<LibraryRepo["list"]>[1]) {
    const { rows, total } = this.repo.list(userId, f);
    return {
      items: rows.map((r) => this.rowToCard(r)),
      page: f.page,
      total,
      has_more: f.page * f.limit < total,
    };
  }

  private rowToCard(r: LibraryRow) {
    return {
      tmdb_id: r.tmdb_id,
      media_type: r.media_type,
      title: r.title,
      release_year: r.release_year,
      backdrop_url: this.tmdb.images.url(r.backdrop_path, "w780"),
      poster_url: this.tmdb.images.url(r.poster_path, "w342"),
      vote_average: r.vote_average,
      user: { status: r.status, is_liked: !!r.is_liked },
      watched_at: r.watched_at,
      updated_at: r.updated_at,
    };
  }
}
