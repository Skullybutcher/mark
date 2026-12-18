# Watchlist API

Backend for the Watchlist Expo app: a TMDB proxy plus per-user library state.
Fastify + TypeScript + SQLite (better-sqlite3) + zod.

## Run
```bash
cp .env.example .env   # set TMDB_ACCESS_TOKEN and AUTH_SECRET
npm install
npm run dev            # or: npm run build && npm start
npm test
```
Load env with `node --env-file=.env dist/server.js` (or your host's env settings).

## Auth
`POST /api/v1/auth/anonymous` -> `{ user_id, token }`. Store the token in `expo-secure-store`
and send `Authorization: Bearer <token>` on every other call.

## Endpoints (all under /api/v1, bearer required except auth)
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/home?type=movie\|tv&page=` | Trending, banner-less titles dropped, user state merged |
| GET | `/search?q=&page=` | movie + tv only, user state merged |
| GET | `/media/:type/:id` | One TMDB call: details, top 8 photos, trailer, user state |
| GET | `/media/:type/:id/trailer` | Lazy trailer lookup for search cards |
| GET | `/library?status=watchlist\|watched\|any&type=&liked=&page=&limit=` | `any` + `liked=true` = Liked view |
| PUT | `/library/:type/:id` | Body `{ status?, is_liked? }`, sends desired state, idempotent |

Errors: `{ "error": { "code", "message" } }` with 400 / 401 / 404 / 502.

## Layout
- `src/library/state.ts` pure state machine (the transition matrix)
- `src/tmdb/` client (retry, backoff, cache), mappers (photo/trailer rules), service
- `src/library/` repo (SQL) and service (transactional PUT)
- `src/routes/` HTTP layer
