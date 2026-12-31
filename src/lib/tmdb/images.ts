import { tmdbImageBase } from './proxy';
export type ImageSize = "w185" | "w342" | "w500" | "w780" | "w1280";

/** Builds TMDB image URLs; base is refreshed from /3/configuration. */
export class ImageUrls {
  constructor(private base = "https://image.tmdb.org/t/p/") {}

  url(path: string | null | undefined, size: ImageSize): string | null {
    if (!path) return null;
    return `${tmdbImageBase ?? this.base}${size}${path}`;
  }

  setBase(base: string) {
    this.base = base.endsWith("/") ? base : `${base}/`;
  }
}
