import { TtlCache } from "../cache.js";

export class TMDBError extends Error {
  constructor(
    public httpStatus: number,
    public statusCode?: number,
    public statusMessage?: string,
  ) {
    super(`TMDB HTTP ${httpStatus}${statusCode ? ` (code ${statusCode}): ${statusMessage}` : ""}`);
  }
}

export interface TmdbClientOptions {
  token: string;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseMs?: number;
}

type Params = Record<string, string | number | boolean | undefined>;

/** Single choke point for TMDB: bearer auth, timeout, retry/backoff, TTL cache. */
export class TmdbClient {
  private cache = new TtlCache<unknown>(2000);
  private fetchImpl: typeof fetch;
  private baseUrl: string;
  private timeoutMs: number;
  private maxRetries: number;
  private retryBaseMs: number;

  constructor(private opts: TmdbClientOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.baseUrl = opts.baseUrl ?? "https://api.themoviedb.org/3";
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.maxRetries = opts.maxRetries ?? 3;
    this.retryBaseMs = opts.retryBaseMs ?? 500;
  }

  get<T>(path: string, params: Params = {}, ttlMs = 0): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const k of Object.keys(params).sort()) {
      const v = params[k];
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
    if (ttlMs <= 0) return this.request<T>(url);
    return this.cache.getOrLoad(url.toString(), ttlMs, () => this.request<T>(url)) as Promise<T>;
  }

  private async request<T>(url: URL): Promise<T> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let res: Response;
      try {
        res = await this.fetchImpl(url, {
          headers: { Authorization: `Bearer ${this.opts.token}`, Accept: "application/json" },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (err) {
        // network error / timeout: retry, then surface as 504-ish
        if (attempt < this.maxRetries) {
          await this.sleep(this.backoff(attempt));
          continue;
        }
        throw new TMDBError(504, undefined, (err as Error).message);
      }

      if (res.ok) return (await res.json()) as T;

      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < this.maxRetries) {
        const ra = Number(res.headers.get("retry-after"));
        await this.sleep(ra > 0 ? Math.min(ra * 1000, 10_000) : this.backoff(attempt));
        continue;
      }

      let body: { status_code?: number; status_message?: string } = {};
      try {
        body = (await res.json()) as typeof body;
      } catch {
        /* gateway errors may be HTML/plain text */
      }
      throw new TMDBError(res.status, body.status_code, body.status_message);
    }
    throw new Error("unreachable");
  }

  private backoff(attempt: number) {
    const base = Math.min(this.retryBaseMs * 2 ** attempt, 8000);
    return base / 2 + Math.random() * (base / 2); // jitter
  }

  private sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }
}
