export type MediaType = "movie" | "tv";
export type WatchStatus = "none" | "watchlist" | "watched";

export interface UserState {
  status: WatchStatus;
  is_liked: boolean;
}

/** Card shown in every gallery list (home, search, watchlist, watched). */
export interface MediaCard {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  release_year: string | null;
  backdrop_url: string | null; // w780
  poster_url: string | null; // w342
  vote_average: number | null;
  user: UserState;
}

export interface Photo {
  thumb_url: string; // w780
  url: string; // w1280 (lightbox)
  width: number;
  height: number;
}

export interface Trailer {
  key: string;
  url: string;
}

export interface CastMember {
  tmdb_id: number;
  name: string;
  character: string | null;
  profile_url: string | null;
}

export interface MediaDetail {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  tagline: string | null;
  overview: string;
  release_year: string | null;
  runtime_minutes: number | null;
  seasons: number | null;
  episodes: number | null;
  genres: string[];
  vote_average: number | null;
  vote_count: number | null;
  tmdb_status: string | null;
  imdb_id: string | null;
  imdb_rating: number | null;
  imdb_votes: number | null;
  hero_url: string | null; // w1280
  backdrop_url: string | null; // w780
  poster_url: string | null; // w500
  photos: Photo[];
  cast: CastMember[];
  trailer: Trailer | null;
  user: UserState;
}

/** Metadata snapshot stored next to the user's state. */
export interface Snapshot {
  title: string;
  release_year: string | null;
  backdrop_path: string | null;
  poster_path: string | null;
  vote_average: number | null;
}

export interface SeriesEpisode {
  episode_number: number;
  name: string;
  air_date: string | null;
  tmdb_rating: number | null;
  imdb_rating: number | null;
}

export interface SeriesSeason {
  season_number: number;
  tmdb_avg: number | null;
  imdb_avg: number | null;
  episodes: SeriesEpisode[];
}

export interface SeriesEpisodes {
  tmdb_id: number;
  imdb_id: string | null;
  seasons: SeriesSeason[];
}

export type MediaPage = { items: MediaCard[]; page: number; total_pages: number; has_more: boolean };
export type LibraryCard = MediaCard & { watched_at: string | null; updated_at: string };
export type LibraryPage = { items: LibraryCard[]; page: number; total: number; has_more: boolean };
export type LibraryFilters = { status: 'watchlist' | 'watched' | 'any'; type?: MediaType; liked?: boolean };
export type MediaPatch = Partial<UserState>;
export type PutResult = UserState & {
  media_type: MediaType;
  tmdb_id: number;
  watched_at: string | null;
  updated_at: string;
};
