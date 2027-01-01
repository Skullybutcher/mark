import { tmdbProxyOrigin } from './tmdb/proxy';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export class MissingApiKeyError extends ApiError {
  constructor(public provider: 'tmdb' | 'omdb') {
    super(400, 'missing_api_key', provider === 'tmdb'
      ? 'Add a TMDB Read Access Token in Settings to browse titles.'
      : 'Add an OMDb API key in Settings to see IMDb ratings.');
    this.name = 'MissingApiKeyError';
  }
}

export async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const { origin } = new URL(url);
  if (origin !== 'https://api.themoviedb.org' && origin !== 'https://www.omdbapi.com' && origin !== 'https://seriesgraph.com' && origin !== tmdbProxyOrigin) {
    throw new ApiError(400, 'unsupported_origin', 'Unsupported provider origin.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
