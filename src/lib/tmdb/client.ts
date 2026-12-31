import { ApiError, fetchWithTimeout, MissingApiKeyError } from '../api';
import { TtlCache } from '../cache';
import { getProviderKey } from '../credentials';
import { tmdbApiBase } from './proxy';

const base = tmdbApiBase;
type Params = Record<string, string | number | boolean | undefined>;

export async function validateTmdbToken(token: string): Promise<boolean> {
  let response: Response;
  try {
    response = await fetchWithTimeout(base + '/authentication', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    }, 30_000);
  } catch (error) {
    if (__DEV__) {
      const details = error instanceof Error ? error.message : 'unknown error';
      console.warn('[TMDB validation] request failed', {
        name: error instanceof Error ? error.name : 'unknown',
        message: token ? details.replaceAll(token, '[redacted]') : details,
      });
    }
    throw new ApiError(504, 'tmdb_unavailable', 'Could not reach TMDB. Check your internet connection or Private DNS settings, then try again.');
  }
  if (__DEV__) console.warn('[TMDB validation] response status', response.status);
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new ApiError(response.status, 'tmdb_unavailable', 'TMDB could not verify the token. Try again.');
  const result: { success?: boolean } = await response.json();
  return result.success === true;
}

export class TmdbClient {
  private scope?: { token: string; cache: TtlCache<unknown> };

  async get<T>(path: string, params: Params = {}, ttlMs = 0): Promise<T> {
    const token = await getProviderKey('tmdbToken');
    if (!token) {
      this.scope = undefined;
      throw new MissingApiKeyError('tmdb');
    }
    if (this.scope?.token !== token) this.scope = { token, cache: new TtlCache(300) };

    const url = new URL(base + path);
    for (const key of Object.keys(params).sort()) {
      const value = params[key];
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const load = () => this.request<T>(url.toString(), token);
    return ttlMs > 0 ? this.scope.cache.getOrLoad(url.toString(), ttlMs, load) as Promise<T> : load();
  }

  private async request<T>(url: string, token: string): Promise<T> {
    const maxRetries = 2;
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await fetchWithTimeout(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
      } catch {
        if (attempt >= maxRetries) throw new ApiError(504, 'tmdb_unavailable', 'Could not reach TMDB. Try again.');
        await this.backoff(attempt);
        continue;
      }
      if (response.ok) return await response.json() as T;
      if (attempt < maxRetries && (response.status === 429 || response.status >= 500)) {
        await this.backoff(attempt, Number(response.headers.get('retry-after')));
        continue;
      }
      const message = response.status === 401 || response.status === 403
        ? 'TMDB rejected the access token. Check it in Settings.'
        : response.status === 404 ? 'Title not found.' : 'TMDB is unavailable. Try again.';
      throw new ApiError(response.status, 'tmdb_error', message);
    }
  }

  private backoff(attempt: number, retryAfter = 0): Promise<void> {
    const delay = retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : 500 * 2 ** attempt + Math.random() * 250;
    return new Promise((resolve) => setTimeout(resolve, delay));
  }
}
