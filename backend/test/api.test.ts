import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { openDb } from "../src/db.js";

const movie550 = {
  id: 550, title: "Fight Club", release_date: "1999-10-15", backdrop_path: "/bd.jpg", poster_path: "/p.jpg",
  vote_average: 8.43, runtime: 139, genres: [{ id: 18, name: "Drama" }], overview: "...",
  images: { backdrops: [{ file_path: "/a.jpg", iso_639_1: null, vote_average: 5, vote_count: 2, width: 1920, height: 1080 }] },
  videos: { results: [{ key: "abc", site: "YouTube", type: "Trailer", official: true, published_at: "2020-01-01" }] },
};

function fakeTmdb() {
  return vi.fn(async (input: URL | string | Request) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.pathname === "/3/configuration") return json({ images: { secure_base_url: "https://image.tmdb.org/t/p/" } });
    if (url.pathname === "/3/trending/movie/week")
      return json({ page: 1, total_pages: 40000, results: [
        { id: 550, title: "Fight Club", release_date: "1999-10-15", backdrop_path: "/bd.jpg", poster_path: null, vote_average: 8.4 },
        { id: 999, title: "No Banner", backdrop_path: null },
      ] });
    if (url.pathname === "/3/search/multi")
      return json({ page: 1, total_pages: 1, results: [
        { id: 1, media_type: "person", name: "Someone" },
        { id: 550, media_type: "movie", title: "Fight Club", backdrop_path: "/bd.jpg" },
        { id: 2, media_type: "tv", name: "Show", first_air_date: "2011-04-17", backdrop_path: null },
      ] });
    if (url.pathname === "/3/movie/550") return json(movie550);
    if (url.pathname === "/3/movie/550/videos") return json({ results: movie550.videos.results });
    if (url.pathname === "/3/movie/404") return json({ success: false, status_code: 34, status_message: "nope" }, 404);
    return json({ success: false, status_code: 34, status_message: "nope" }, 404);
  });
}

let app: FastifyInstance;
let fetchMock: ReturnType<typeof fakeTmdb>;
let auth: { authorization: string };

beforeEach(async () => {
  fetchMock = fakeTmdb();
  app = await buildApp({
    config: { port: 0, host: "", tmdbToken: "t", authSecret: "test-secret-0123456789", dbPath: ":memory:", language: "en-US", rateLimitPerMinute: 0 },
    fetchImpl: fetchMock as unknown as typeof fetch,
    db: openDb(":memory:"),
  });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/anonymous" });
  auth = { authorization: `Bearer ${res.json().token}` };
});

const put = (url: string, payload: unknown, headers = auth) => app.inject({ method: "PUT", url, payload: payload as object, headers });
const get = (url: string, headers = auth) => app.inject({ method: "GET", url, headers });

describe("auth", () => {
  it("rejects missing and tampered tokens", async () => {
    expect((await get("/api/v1/home?type=movie", { authorization: "" })).statusCode).toBe(401);
    expect((await get("/api/v1/home?type=movie", { authorization: auth.authorization + "x" })).statusCode).toBe(401);
  });
});

describe("home & search", () => {
  it("drops banner-less items, clamps pages, and merges user state", async () => {
    await put("/api/v1/library/movie/550", { status: "watchlist", is_liked: true });
    const res = await get("/api/v1/home?type=movie");
    const body = res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ tmdb_id: 550, user: { status: "watchlist", is_liked: true } });
    expect(body.items[0].backdrop_url).toBe("https://image.tmdb.org/t/p/w780/bd.jpg");
    expect(body.total_pages).toBe(500);
  });

  it("validates page cap and type", async () => {
    expect((await get("/api/v1/home?type=movie&page=501")).statusCode).toBe(400);
    expect((await get("/api/v1/home?type=person")).statusCode).toBe(400);
  });

  it("search filters out people and skips TMDB for empty queries", async () => {
    const res = await get("/api/v1/search?q=fight");
    expect(res.json().items.map((i: { media_type: string }) => i.media_type)).toEqual(["movie", "tv"]);
    const calls = fetchMock.mock.calls.length;
    expect((await get("/api/v1/search?q=%20%20")).json().items).toEqual([]);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });
});

describe("detail", () => {
  it("returns hydrated detail in one TMDB call and caches it", async () => {
    const before = fetchMock.mock.calls.filter(([u]) => String(u).includes("/movie/550?")).length;
    const res = await get("/api/v1/media/movie/550");
    expect(res.statusCode).toBe(200);
    const d = res.json();
    expect(d).toMatchObject({ title: "Fight Club", runtime_minutes: 139, genres: ["Drama"], trailer: { key: "abc" }, user: { status: "none" } });
    expect(d.photos).toHaveLength(1);
    await get("/api/v1/media/movie/550");
    const after = fetchMock.mock.calls.filter(([u]) => String(u).includes("/movie/550?")).length;
    expect(after - before).toBe(1);
    const sent = String(fetchMock.mock.calls.find(([u]) => String(u).includes("/movie/550?"))![0]);
    expect(sent).toContain("append_to_response=images%2Cvideos");
    expect(sent).toContain("include_video_language=en%2Cnull");
  });

  it("404s unknown titles", async () => {
    expect((await get("/api/v1/media/movie/404")).statusCode).toBe(404);
  });

  it("lazy trailer endpoint", async () => {
    expect((await get("/api/v1/media/movie/550/trailer")).json().trailer.url).toContain("v=abc");
  });
});

describe("library", () => {
  it("watchlist -> watched moves the title between lists", async () => {
    await put("/api/v1/library/movie/550", { status: "watchlist" });
    expect((await get("/api/v1/library?status=watchlist")).json().total).toBe(1);

    const r = await put("/api/v1/library/movie/550", { status: "watched" });
    expect(r.json()).toMatchObject({ status: "watched" });
    expect(r.json().watched_at).toBeTruthy();

    expect((await get("/api/v1/library?status=watchlist")).json().total).toBe(0);
    const watched = (await get("/api/v1/library?status=watched&type=movie")).json();
    expect(watched.items[0]).toMatchObject({ title: "Fight Club", release_year: "1999", user: { status: "watched" } });
  });

  it("like is independent; removing status+like deletes the row", async () => {
    await put("/api/v1/library/movie/550", { is_liked: true });
    expect((await get("/api/v1/library?status=any&liked=true")).json().total).toBe(1);
    expect((await get("/api/v1/library?status=watchlist")).json().total).toBe(0);

    await put("/api/v1/library/movie/550", { status: "watched" });
    await put("/api/v1/library/movie/550", { status: "none", is_liked: false });
    expect((await get("/api/v1/library?status=any")).json().total).toBe(0);
  });

  it("is idempotent and does not call TMDB again once the row exists", async () => {
    await put("/api/v1/library/movie/550", { status: "watched" });
    const first = (await get("/api/v1/library?status=watched")).json().items[0];
    const calls = fetchMock.mock.calls.length;
    await put("/api/v1/library/movie/550", { status: "watched" });
    expect(fetchMock.mock.calls.length).toBe(calls);
    expect((await get("/api/v1/library?status=watched")).json().items[0].watched_at).toBe(first.watched_at);
  });

  it("rejects junk ids and empty bodies; creates no rows for unknown titles", async () => {
    expect((await put("/api/v1/library/movie/404", { status: "watched" })).statusCode).toBe(404);
    expect((await put("/api/v1/library/movie/550", {})).statusCode).toBe(400);
    expect((await put("/api/v1/library/movie/550", { status: "banana" })).statusCode).toBe(400);
    expect((await get("/api/v1/library?status=any")).json().total).toBe(0);
  });

  it("isolates users", async () => {
    await put("/api/v1/library/movie/550", { status: "watched" });
    const other = await app.inject({ method: "POST", url: "/api/v1/auth/anonymous" });
    const h = { authorization: `Bearer ${other.json().token}` };
    expect((await get("/api/v1/library?status=watched", h)).json().total).toBe(0);
  });
});

describe("upstream resilience", () => {
  it("retries 429 then succeeds; maps persistent 5xx to 502", async () => {
    let n = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.startsWith("/3/trending")) {
        n++;
        return n === 1
          ? new Response("{}", { status: 429, headers: { "retry-after": "0" } })
          : new Response(JSON.stringify({ page: 1, total_pages: 1, results: [] }), { status: 200 });
      }
      return new Response("<html>bad gateway</html>", { status: 502 });
    });
    expect((await get("/api/v1/home?type=movie")).statusCode).toBe(200);
    const bad = await get("/api/v1/search?q=zzz");
    expect(bad.statusCode).toBe(502);
    expect(bad.json().error.code).toBe("upstream_error");
  });
});
