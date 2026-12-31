const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Expose-Headers': 'X-Proxy-Cache, Retry-After',
};
function failure(status, message) {
  return Response.json({ error: { code: 'proxy_error', message } }, {
    status, headers: { ...cors, 'Cache-Control': 'no-store' },
  });
}
export function route(url) {
  const path = url.pathname.replace(/^\/tmdb\/3/, '');
  const allowed = /^\/(authentication|configuration|search\/multi|trending\/(movie|tv)\/week|(?:movie|tv)\/[1-9]\d*(?:\/(?:videos|images|credits|external_ids))?|tv\/[1-9]\d*\/season\/\d+)$/;
  if (url.pathname.startsWith('/tmdb/3/') && allowed.test(path)) {
    const upstream = new URL(`https://api.themoviedb.org/3${path}`);
    const params = new Set(['page', 'language', 'query', 'include_adult', 'append_to_response', 'include_image_language', 'include_video_language', 'region', 'year', 'first_air_date_year']);
    for (const [key, value] of url.searchParams) {
      if (!params.has(key) || value.length > 2048) return null;
      upstream.searchParams.set(key, value);
    }
    upstream.searchParams.sort();
    return { upstream, image: false, validation: path === '/authentication', ttl: path === '/configuration' ? 86400 : 300 };
  }
  if (/^\/images\/(w185|w342|w500|w780|w1280)\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(url.pathname) && !url.search) {
    return { upstream: new URL(`https://image.tmdb.org/t/p/${url.pathname.slice(8)}`), image: true, validation: false, ttl: 604800 };
  }
  return null;
}
export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!['GET', 'HEAD'].includes(request.method)) return failure(405, 'Only read requests are supported.');
    const url = new URL(request.url);
    if (url.pathname === '/health') return Response.json({ ok: true }, { headers: cors });
    const target = route(url);
    if (!target) return failure(404, 'Unsupported TMDB route.');
    const authorization = request.headers.get('Authorization') ?? '';
    if (!target.image && !/^Bearer [A-Za-z0-9._-]{10,4096}$/.test(authorization)) return failure(401, 'A TMDB bearer token is required.');
    const cacheUrl = new URL(url.origin + '/cache' + target.upstream.pathname);
    cacheUrl.search = target.upstream.search;
    if (!target.image) {
      // Partition cache by token digest; never store raw credentials in keys.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(authorization));
      cacheUrl.searchParams.set('__scope', Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join(''));
    }
    const key = new Request(cacheUrl.toString());
    const cache = caches.default;
    if (!target.validation) {
      const cached = await cache.match(key);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set('X-Proxy-Cache', 'HIT');
        if (!target.image) headers.set('Cache-Control', 'no-store');
        return new Response(request.method === 'HEAD' ? null : cached.body, { headers, status: cached.status });
      }
    }
    let upstream;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      upstream = await fetch(target.upstream.toString(), {
        headers: target.image ? {} : { Authorization: authorization, Accept: 'application/json' },
        redirect: 'manual', signal: controller.signal,
      });
    } catch (error) {
      // Do not include URLs, headers or credentials in diagnostics.
      console.error('TMDB upstream fetch failed', { name: error?.name, timeout: controller.signal.aborted, image: target.image });
      return failure(502, controller.signal.aborted ? 'TMDB request timed out.' : 'Could not reach TMDB from the proxy.');
    } finally { clearTimeout(timeout); }
    if (upstream.status >= 300 && upstream.status < 400) {
      return failure(502, 'Unexpected redirect from TMDB.');
    }
    const headers = new Headers(cors);
    headers.set('Content-Type', upstream.headers.get('Content-Type') ?? (target.image ? 'application/octet-stream' : 'application/json'));
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Proxy-Cache', 'MISS');
    if (upstream.headers.has('Retry-After')) headers.set('Retry-After', upstream.headers.get('Retry-After'));
    const cacheable = upstream.ok && !target.validation;
    headers.set('Cache-Control', cacheable && target.image ? `public, max-age=${target.ttl}` : 'no-store');
    const response = new Response(upstream.body, { status: upstream.status, headers });
    if (cacheable) {
      const stored = response.clone();
      stored.headers.set('Cache-Control', `public, max-age=${target.ttl}`);
      ctx.waitUntil(cache.put(key, stored).catch(() => {}));
    }
    return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers: response.headers });
  },
};
