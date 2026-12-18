import { describe, expect, it } from "vitest";
import { ImageUrls } from "../src/tmdb/images.js";
import { mapDetail, releaseYear, selectTopPhotos, selectTrailer, snapshotOf, type RawImage } from "../src/tmdb/mappers.js";

const img = new ImageUrls("https://image.tmdb.org/t/p/");
const bd = (p: string, lang: string | null, va: number, vc = 1): RawImage => ({
  file_path: p, iso_639_1: lang, vote_average: va, vote_count: vc, width: 1920, height: 1080,
});

describe("releaseYear", () => {
  it("handles empty / missing / valid", () => {
    expect(releaseYear("")).toBeNull();
    expect(releaseYear(undefined)).toBeNull();
    expect(releaseYear("1999-10-15")).toBe("1999");
  });
});

describe("selectTopPhotos", () => {
  it("prefers textless, sorts by vote, caps at 8, dedupes, fills with en", () => {
    const all = [
      bd("/en-hi.jpg", "en", 9),
      bd("/null-low.jpg", null, 3),
      bd("/null-hi.jpg", null, 7),
      bd("/null-hi.jpg", null, 7), // dupe
      ...Array.from({ length: 10 }, (_, i) => bd(`/en-${i}.jpg`, "en", i)),
    ];
    const out = selectTopPhotos(all, img);
    expect(out).toHaveLength(8);
    expect(out[0]!.url).toContain("/w1280/null-hi.jpg");
    expect(out[1]!.url).toContain("/null-low.jpg");
    expect(out[2]!.url).toContain("/en-hi.jpg");
    expect(out.filter((p) => p.url.includes("null-hi"))).toHaveLength(1);
  });
  it("empty input", () => expect(selectTopPhotos(undefined, img)).toEqual([]));
});

describe("selectTrailer", () => {
  it("YouTube Trailer, official first, then newest", () => {
    const t = selectTrailer([
      { key: "teaser", site: "YouTube", type: "Teaser", official: true, published_at: "2024-01-01" },
      { key: "unofficial", site: "YouTube", type: "Trailer", official: false, published_at: "2025-01-01" },
      { key: "old-official", site: "YouTube", type: "Trailer", official: true, published_at: "2020-01-01" },
      { key: "new-official", site: "YouTube", type: "Trailer", official: true, published_at: "2023-01-01" },
      { key: "vimeo", site: "Vimeo", type: "Trailer", official: true, published_at: "2026-01-01" },
    ]);
    expect(t).toEqual({ key: "new-official", url: "https://www.youtube.com/watch?v=new-official" });
  });
  it("falls back to teaser, then null", () => {
    expect(selectTrailer([{ key: "t", site: "YouTube", type: "Teaser" }])?.key).toBe("t");
    expect(selectTrailer([])).toBeNull();
  });
});

describe("movie vs tv field mapping", () => {
  it("tv uses name/first_air_date", () => {
    expect(snapshotOf({ id: 1, name: "Show", first_air_date: "2011-04-17" }, "tv")).toMatchObject({ title: "Show", release_year: "2011" });
  });
  it("detail handles null images and tv runtime", () => {
    const d = mapDetail({ id: 1, name: "S", episode_run_time: [45], number_of_seasons: 3 }, "tv", img);
    expect(d).toMatchObject({ runtime_minutes: 45, seasons: 3, hero_url: null, photos: [], trailer: null });
  });
});
