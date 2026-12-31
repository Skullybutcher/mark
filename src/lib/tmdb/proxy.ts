/** Optional HTTPS relay. Leave unset to use TMDB directly. */
const configured = process.env.EXPO_PUBLIC_TMDB_PROXY_URL?.trim().replace(/\/+$/, '');
function resolveProxy(): string | null {
  if (!configured) return null;
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('EXPO_PUBLIC_TMDB_PROXY_URL must be an HTTPS origin without a path.');
  }
  return url.origin;
}
export const tmdbProxyOrigin = resolveProxy();
export const tmdbApiBase = tmdbProxyOrigin ? `${tmdbProxyOrigin}/tmdb/3` : 'https://api.themoviedb.org/3';
export const tmdbImageBase = tmdbProxyOrigin ? `${tmdbProxyOrigin}/images/` : null;
