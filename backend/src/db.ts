import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type DB = Database.Database;

export function openDb(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS library_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tmdb_id INTEGER NOT NULL,
      media_type TEXT NOT NULL CHECK (media_type IN ('movie','tv')),
      status TEXT NOT NULL CHECK (status IN ('none','watchlist','watched')),
      is_liked INTEGER NOT NULL DEFAULT 0 CHECK (is_liked IN (0,1)),
      title TEXT NOT NULL,
      release_year TEXT,
      backdrop_path TEXT,
      poster_path TEXT,
      vote_average REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      status_changed_at TEXT NOT NULL,
      watched_at TEXT,
      UNIQUE (user_id, media_type, tmdb_id)
    );

    CREATE INDEX IF NOT EXISTS idx_library_list
      ON library_entries (user_id, status, media_type, status_changed_at DESC);
  `);
  return db;
}
