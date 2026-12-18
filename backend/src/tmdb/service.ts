import type { MediaCard, MediaDetail, MediaType, Snapshot, Trailer } from "../types.js";
import { TmdbClient } from "./client.js";
import { ImageUrls } from "./images.js";
import {
  cardFromRaw,
  mapDetail,
  selectTrailer,
  snapshotOf,
  type RawDetail,
  type RawListItem,
  type RawVideo,
} from "./mappers.js";

const MIN = 60_000;
const HOUR = 60 * MIN;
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

  /** Single round-trip: details + images + videos. */
  detailRaw(type: MediaType, id: number): Promise<RawDetail> {
    return this.client.get<RawDetail>(
      `/${type}/${id}`,
      {
        language: this.language,
        append_to_response: "images,videos",
        include_image_language: "en,null",
        include_video_language: "en,null", // without this, language= hides non-localised trailers
      },
      12 * HOUR,
    );
  }

  async detail(type: MediaType, id: number): Promise<{ detail: MediaDetail; snapshot: Snapshot }> {
    const raw = await this.detailRaw(type, id);
    return { detail: mapDetail(raw, type, this.images), snapshot: snapshotOf(raw, type) };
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
