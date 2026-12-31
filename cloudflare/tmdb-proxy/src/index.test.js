import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { route } from './index.js';

test('restricts upstreams, paths, sizes and query parameters', () => {
  for (const path of ['/tmdb/3/search/multi?query=Dark', '/tmdb/3/tv/1399?append_to_response=season/1&include_video_language=en,null', '/tmdb/3/authentication', '/images/w780/abc.jpg']) {
    assert.ok(route(new URL('https://proxy.example' + path)), path);
  }
  for (const path of ['/tmdb/3/account', '/tmdb/3/movie/1?api_key=secret', '/images/original/abc.jpg', '/images/w780/abc.jpg?url=https://evil.example', '/https://evil.example']) {
    assert.equal(route(new URL('https://proxy.example' + path)), null, path);
  }
});

test('caches successful results, isolates tokens, bypasses validation cache', async () => {
  const oldFetch = globalThis.fetch;
  const oldCaches = globalThis.caches;
  const entries = new Map();
  const pending = [];
  let calls = 0;
  globalThis.caches = { default: {
    match: async key => entries.get(key.url)?.clone(),
    put: async (key, response) => { entries.set(key.url, response); },
  } };
  globalThis.fetch = async () => { calls++; return Response.json({ success: true }); };
  const ctx = { waitUntil: promise => pending.push(promise) };
  const request = (path, token = 'abcdefghij') => new Request('https://proxy.example' + path, { headers: { Authorization: `Bearer ${token}` } });
  try {
    assert.equal((await worker.fetch(request('/tmdb/3/movie/1'), {}, ctx)).headers.get('X-Proxy-Cache'), 'MISS');
    await Promise.all(pending);
    const hit = await worker.fetch(request('/tmdb/3/movie/1'), {}, ctx);
    assert.equal(hit.headers.get('X-Proxy-Cache'), 'HIT');
    assert.equal(hit.headers.get('Cache-Control'), 'no-store');
    await worker.fetch(request('/tmdb/3/movie/1', 'differenttoken'), {}, ctx);
    assert.equal(calls, 2);
    await worker.fetch(request('/tmdb/3/authentication'), {}, ctx);
    await worker.fetch(request('/tmdb/3/authentication'), {}, ctx);
    assert.equal(calls, 4);
    assert.equal((await worker.fetch(new Request('https://proxy.example/tmdb/3/movie/1'), {}, ctx)).status, 401);
    assert.equal((await worker.fetch(new Request('https://proxy.example/images/w780/abc.jpg'), {}, ctx)).status, 200);
    assert.ok([...entries.keys()].every(key => !key.includes('abcdefghij')));
  } finally { globalThis.fetch = oldFetch; globalThis.caches = oldCaches; }
});
