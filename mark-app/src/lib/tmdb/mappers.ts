import type { MediaCard, MediaDetail, MediaType, Photo, Snapshot, Trailer, UserState } from '@/types/api';
import type { ImageUrls } from './images';

export const NO_STATE: UserState = { status: "none", is_liked: false };

/* ---------- raw TMDB shapes (only fields we use) ---------- */
export interface RawListItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  backdrop_path?: string | null;
  poster_path?: string | null;
  vote_average?: number;
}

export interface RawImage {
  file_path: string;
  iso_639_1: string | null;
  vote_average: number;
  vote_count: number;
  width: number;
  height: number;
}

export interface RawVideo {
  key: string;
  site: string;
  type: string;
  official?: boolean;
  published_at?: string;
}

export interface RawDetail extends RawListItem {
  original_title?: string;
  original_name?: string;
  tagline?: string;
  overview?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  genres?: { id: number; name: string }[];
  vote_count?: number;
  status?: string;
  imdb_id?: string | null;
  external_ids?: { imdb_id?: string | null };
  last_air_date?: string | null;
  seasons?: { season_number: number }[];
  images?: { backdrops?: RawImage[] };
  videos?: { results?: RawVideo[] };
  credits?: {
    cast?: {
      id: number;
      name: string;
      character?: string | null;
      profile_path?: string | null;
    }[];
  };
}

/* ---------- helpers ---------- */
/** "1999-10-15" -> "1999"; "" / undefined -> null (TMDB often returns empty strings). */
export function releaseYear(date: string | undefined | null): string | null {
  if (!date || date.length < 4) return null;
  const y = date.slice(0, 4);
  return /^\d{4}$/.test(y) ? y : null;
}

const round1 = (n: number | undefined | null) =>
  typeof n === "number" && n > 0 ? Math.round(n * 10) / 10 : null;

export function titleOf(raw: RawListItem, type: MediaType): string {
  return (type === "movie" ? raw.title : raw.name) ?? raw.title ?? raw.name ?? "Untitled";
}

export function yearOf(raw: RawListItem, type: MediaType): string | null {
  return releaseYear(type === "movie" ? raw.release_date : raw.first_air_date);
}

export function snapshotOf(raw: RawListItem, type: MediaType): Snapshot {
  return {
    title: titleOf(raw, type),
    release_year: yearOf(raw, type),
    backdrop_path: raw.backdrop_path ?? null,
    poster_path: raw.poster_path ?? null,
    vote_average: round1(raw.vote_average),
  };
}

export function cardFromSnapshot(
  s: Snapshot,
  type: MediaType,
  tmdbId: number,
  img: ImageUrls,
  user: UserState = NO_STATE,
): MediaCard {
  return {
    tmdb_id: tmdbId,
    media_type: type,
    title: s.title,
    release_year: s.release_year,
    backdrop_url: img.url(s.backdrop_path, "w780"),
    poster_url: img.url(s.poster_path, "w342"),
    vote_average: s.vote_average,
    user,
  };
}

export function cardFromRaw(raw: RawListItem, type: MediaType, img: ImageUrls): MediaCard {
  return cardFromSnapshot(snapshotOf(raw, type), type, raw.id, img);
}

/** Spec rule: prefer textless (iso null) stills, best-voted first, top N. Fill with English if short. */
export function selectTopPhotos(backdrops: RawImage[] | undefined, img: ImageUrls, limit = 8): Photo[] {
  if (!backdrops?.length) return [];
  const seen = new Set<string>();
  const unique = backdrops.filter((b) => b.file_path && !seen.has(b.file_path) && seen.add(b.file_path));
  const rank = (a: RawImage, b: RawImage) =>
    b.vote_average - a.vote_average || b.vote_count - a.vote_count || b.width - a.width;
  const textless = unique.filter((b) => b.iso_639_1 === null).sort(rank);
  const rest = unique.filter((b) => b.iso_639_1 !== null).sort(rank);
  return [...textless, ...rest].slice(0, limit).map((b) => ({
    thumb_url: img.url(b.file_path, "w780")!,
    url: img.url(b.file_path, "w1280")!,
    width: b.width,
    height: b.height,
  }));
}

/** YouTube Trailer > official > newest. Falls back to a Teaser if no Trailer exists. */
export function selectTrailer(videos: RawVideo[] | undefined): Trailer | null {
  const yt = (videos ?? []).filter((v) => v.site === "YouTube" && v.key);
  const pick = (type: string) =>
    yt
      .filter((v) => v.type === type)
      .sort(
        (a, b) =>
          Number(!!b.official) - Number(!!a.official) ||
          Date.parse(b.published_at ?? "") - Date.parse(a.published_at ?? "") ||
          0,
      )[0];
  const best = pick("Trailer") ?? pick("Teaser");
  return best ? { key: best.key, url: `https://www.youtube.com/watch?v=${best.key}` } : null;
}

export function mapDetail(raw: RawDetail, type: MediaType, img: ImageUrls, user: UserState = NO_STATE): MediaDetail {
  const snap = snapshotOf(raw, type);
  return {
    tmdb_id: raw.id,
    media_type: type,
    title: snap.title,
    tagline: raw.tagline || null,
    overview: raw.overview ?? "",
    release_year: snap.release_year,
    runtime_minutes: type === "movie" ? (raw.runtime || null) : (raw.episode_run_time?.[0] ?? null),
    seasons: type === "tv" ? (raw.number_of_seasons ?? null) : null,
    episodes: type === "tv" ? (raw.number_of_episodes ?? null) : null,
    genres: (raw.genres ?? []).map((g) => g.name),
    vote_average: snap.vote_average,
    vote_count: raw.vote_count ?? null,
    tmdb_status: raw.status ?? null,
    imdb_id: raw.external_ids?.imdb_id || raw.imdb_id || null,
    imdb_rating: null,
    imdb_votes: null,
    hero_url: img.url(raw.backdrop_path, "w1280"),
    backdrop_url: img.url(raw.backdrop_path, "w780"),
    poster_url: img.url(raw.poster_path, "w500"),
    photos: selectTopPhotos(raw.images?.backdrops, img),
    cast: (raw.credits?.cast ?? []).slice(0, 12).map((member) => ({
      tmdb_id: member.id,
      name: member.name,
      character: member.character || null,
      profile_url: img.url(member.profile_path, "w185"),
    })),
    trailer: selectTrailer(raw.videos?.results),
    user,
  };
}
