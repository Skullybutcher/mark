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
  hero_url: string | null; // w1280
  backdrop_url: string | null; // w780
  poster_url: string | null; // w500
  photos: Photo[];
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
