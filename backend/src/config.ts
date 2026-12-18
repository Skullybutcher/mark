export interface Config {
  port: number;
  host: string;
  tmdbToken: string;
  authSecret: string;
  dbPath: string;
  language: string;
  rateLimitPerMinute: number; // 0 disables
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const tmdbToken = env.TMDB_ACCESS_TOKEN;
  const authSecret = env.AUTH_SECRET;
  if (!tmdbToken) throw new Error("TMDB_ACCESS_TOKEN is required");
  if (!authSecret || authSecret.length < 16) {
    throw new Error("AUTH_SECRET is required (min 16 chars)");
  }
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? "0.0.0.0",
    tmdbToken,
    authSecret,
    dbPath: env.DB_PATH ?? "./data/watchlist.db",
    language: env.TMDB_LANGUAGE ?? "en-US",
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE ?? 300),
  };
}
