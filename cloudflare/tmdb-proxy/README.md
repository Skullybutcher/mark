# Mark TMDB proxy

Run these PowerShell commands from the project:

```powershell
Set-Location C:\m\cloudflare\tmdb-proxy
npm install
npx wrangler login
npm run deploy
```

Wrangler prints an HTTPS URL such as `https://mark-tmdb-proxy.YOUR-SUBDOMAIN.workers.dev`.
No Cloudflare secret is required: the app forwards each user's locally stored TMDB bearer token over HTTPS. The Worker only permits supported read-only TMDB endpoints and image sizes; it cannot fetch arbitrary hosts. Images are public, as on TMDB itself. CORS is not authentication or abuse protection. Before a public launch, configure Cloudflare rate limiting for your deployment and monitor quota usage.

Add the deployed origin to `C:\m\.env` (no path):

```dotenv
EXPO_PUBLIC_TMDB_PROXY_URL=https://mark-tmdb-proxy.YOUR-SUBDOMAIN.workers.dev
```

Restart Metro with `npx expo start --clear` from `C:\m`. Existing installed standalone builds need a new JavaScript bundle: publish a compatible EAS Update if already configured, or rebuild the APK. No native package was added. Keep entering/validating your TMDB token in Settings. Leaving the variable blank restores direct TMDB access. OMDb, Firebase and YouTube remain unchanged.

Verify `https://YOUR-WORKER/health` returns `{"ok":true}`. Test browsing, search, cast, episode ratings, images and token validation on mobile with Private DNS disabled. In a browser or HTTP client, repeated successful image/API requests show `X-Proxy-Cache: HIT` after the asynchronous cache write completes (same edge location).

Successful API results cache for 5 minutes (configuration: 24 hours), partitioned by SHA-256 token digest. Validation and errors are never cached. Images cache for 7 days at the edge and on clients. API cache hits are served with `no-store` to prevent intermediaries sharing authenticated results. Token revocation can take up to the API cache TTL to affect already cached reads; token validation always reaches TMDB. Cache API entries are local to each Cloudflare edge and may be evicted early. Worker invocations still count toward plan limits, including cache hits. This is a relay/cache, not image transformation or storage.

Deploy subsequent Worker changes with `npm run deploy`; the app does not need another release if its proxy URL and contract stay the same. You can attach a custom domain through Cloudflare and use that as the configured origin.

Local checks: `npm test` and `npx wrangler deploy --dry-run`. Do not log Authorization headers or full credential-bearing requests.
