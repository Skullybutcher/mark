import type { MediaCard, MediaDetail, MediaType, SeriesEpisodes, Snapshot, Trailer } from '@/types/api';
import { TmdbClient } from './client';
import { ImageUrls } from './images';
import {
  cardFromRaw,
  mapDetail,
  selectTrailer,
  snapshotOf,
  type RawDetail,
  type RawListItem,
  type RawVideo,
} from './mappers';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const SEASON_BATCH_SIZE = 15;

type RawEpisode = {
  episode_number: number;
  name?: string;
  air_date?: string | null;
  vote_average?: number;
  vote_count?: number;
};

type SeasonBatch = Record<string, { episodes?: RawEpisode[] } | undefined>;

function imdbCacheTtl(raw: RawDetail, now = Date.now()): number {
  const recent = [raw.release_date, raw.first_air_date, raw.last_air_date].some((date) => {
    const timestamp = date ? Date.parse(date) : NaN;
    return timestamp >= now - 180 * DAY && timestamp <= now;
  });
  const ongoing = /^(returning series|in production)$/i.test(raw.status ?? "");
  return (ongoing || recent ? DAY : 14 * DAY) / 1000;
}

export function averageRating(ratings: (number | null)[]): number | null {
  const rated = ratings.filter((rating): rating is number => rating !== null);
  return rated.length ? Math.round(10 * rated.reduce((sum, rating) => sum + rating, 0) / rated.length) / 10 : null;
}
export const TMDB_MAX_PAGE = 500;

interface RawPage {
  page: number;
  total_pages: number;
  results: RawListItem[];
}

export interface Page<T> {
  items: T[];
  page: number;
  total_pages: number;
  has_more: boolean;
}

export class TmdbService {
  constructor(
    private client: TmdbClient,
    public images: ImageUrls,
    private language: string,
  ) {}

  /** Refresh the image CDN base from /3/configuration (cache 24h). Failure is non-fatal. */
  async refreshImageConfig(): Promise<void> {
    try {
      const cfg = await this.client.get<{ images: { secure_base_url: string } }>("/configuration", {}, 24 * HOUR);
      this.images.setBase(cfg.images.secure_base_url);
    } catch {
      /* keep default base */
    }
  }

  private toPage(raw: RawPage, items: MediaCard[]): Page<MediaCard> {
    const total = Math.min(raw.total_pages, TMDB_MAX_PAGE);
    return { items, page: raw.page, total_pages: total, has_more: raw.page < total };
  }

  async trending(type: MediaType, page: number): Promise<Page<MediaCard>> {
    const raw = await this.client.get<RawPage>(
      `/trending/${type}/week`,
      { page, language: this.language },
      HOUR,
    );
    // Gallery-first: a banner feed with empty banners is useless, drop them from discovery.
    const items = raw.results.filter((r) => r.backdrop_path).map((r) => cardFromRaw(r, type, this.images));
    return this.toPage(raw, items);
  }

  async search(query: string, page: number): Promise<Page<MediaCard>> {
    const q = query.trim();
    if (!q) return { items: [], page: 1, total_pages: 0, has_more: false };
    const raw = await this.client.get<RawPage>(
      "/search/multi",
      { query: q, page, include_adult: false, language: this.language },
      10 * MIN,
    );
    const items = raw.results
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .map((r) => cardFromRaw(r, r.media_type as MediaType, this.images));
    return this.toPage(raw, items);
  }

  /** Single round-trip: details + images + videos + credits. */
  detailRaw(type: MediaType, id: number): Promise<RawDetail> {
    return this.client.get<RawDetail>(
      `/${type}/${id}`,
      {
        language: this.language,
        append_to_response: "images,videos,credits,external_ids",
        include_image_language: "en,null",
        include_video_language: "en,null", // without this, language= hides non-localised trailers
      },
      12 * HOUR,
    );
  }

  async detail(type: MediaType, id: number): Promise<{ detail: MediaDetail; snapshot: Snapshot; imdbTtlSeconds: number }> {
    const raw = await this.detailRaw(type, id);
    return { detail: mapDetail(raw, type, this.images), snapshot: snapshotOf(raw, type), imdbTtlSeconds: imdbCacheTtl(raw) };
  }

  async seriesEpisodes(id: number): Promise<{ data: SeriesEpisodes; imdbTtlSeconds: number }> {
    const raw = await this.detailRaw("tv", id);
    const seasonNumbers = [...new Set((raw.seasons ?? [])
      .map(({ season_number }) => season_number)
      .filter((number) => Number.isSafeInteger(number) && number > 0))].sort((a, b) => a - b);
    const today = new Date().toISOString().slice(0, 10);
    const data: SeriesEpisodes = {
      tmdb_id: id,
      imdb_id: raw.external_ids?.imdb_id || raw.imdb_id || null,
      seasons: [],
    };

    for (let i = 0; i < seasonNumbers.length; i += SEASON_BATCH_SIZE) {
      const batch = seasonNumbers.slice(i, i + SEASON_BATCH_SIZE);
      const seasons = await this.client.get<SeasonBatch>(`/tv/${id}`, {
        language: this.language,
        append_to_response: batch.map((number) => `season/${number}`).join(","),
      }, HOUR);

      for (const season_number of batch) {
        const episodes = (seasons[`season/${season_number}`]?.episodes ?? [])
          .filter((episode) => Number.isSafeInteger(episode.episode_number) && episode.episode_number > 0)
          .sort((a, b) => a.episode_number - b.episode_number)
          .map((episode) => {
            const air_date = episode.air_date || null;
            const rating = episode.vote_average;
            const rated = (episode.vote_count ?? 0) > 0 && typeof rating === "number" &&
              Number.isFinite(rating) && rating > 0 && rating <= 10 && (!air_date || air_date <= today);
            return {
              episode_number: episode.episode_number,
              name: episode.name || `Episode ${episode.episode_number}`,
              air_date,
              tmdb_rating: rated ? rating : null,
              imdb_rating: null,
            };
          });
        data.seasons.push({
          season_number,
          tmdb_avg: averageRating(episodes.map((episode) => episode.tmdb_rating)),
          imdb_avg: null,
          episodes,
        });
      }
    }
    return { data, imdbTtlSeconds: imdbCacheTtl(raw) };
  }

  async snapshot(type: MediaType, id: number): Promise<Snapshot> {
    return snapshotOf(await this.detailRaw(type, id), type);
  }

  /** Lightweight trailer lookup for list/search cards (no images, no detail payload). */
  async trailer(type: MediaType, id: number): Promise<Trailer | null> {
    const raw = await this.client.get<{ results: RawVideo[] }>(
      `/${type}/${id}/videos`,
      { language: this.language, include_video_language: "en,null" },
      12 * HOUR,
    );
    return selectTrailer(raw.results);
  }
}
