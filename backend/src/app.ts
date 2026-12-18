import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { verifyToken } from "./auth.js";
import type { Config } from "./config.js";
import { openDb, type DB } from "./db.js";
import { AppError } from "./errors.js";
import { LibraryRepo } from "./library/repo.js";
import { LibraryService } from "./library/service.js";
import { authRoutes } from "./routes/auth.js";
import { discoverRoutes } from "./routes/discover.js";
import { libraryRoutes } from "./routes/library.js";
import { TmdbClient, TMDBError } from "./tmdb/client.js";
import { ImageUrls } from "./tmdb/images.js";
import { TmdbService } from "./tmdb/service.js";

declare module "fastify" {
  interface FastifyRequest {
    userId: string;
  }
}

export interface BuildOptions {
  config: Config;
  fetchImpl?: typeof fetch; // inject in tests
  db?: DB;
  logger?: boolean;
}

export async function buildApp(opts: BuildOptions): Promise<FastifyInstance> {
  const { config } = opts;
  const app = Fastify({ logger: opts.logger ?? false });

  const db = opts.db ?? openDb(config.dbPath);
  const repo = new LibraryRepo(db);
  const tmdb = new TmdbService(
    new TmdbClient({ token: config.tmdbToken, fetchImpl: opts.fetchImpl, retryBaseMs: opts.fetchImpl ? 1 : 500 }),
    new ImageUrls(),
    config.language,
  );
  const library = new LibraryService(db, repo, tmdb);

  await app.register(cors, { origin: true });
  if (config.rateLimitPerMinute > 0) {
    await app.register(rateLimit, { max: config.rateLimitPerMinute, timeWindow: "1 minute" });
  }

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: { code: "validation_error", message: "Invalid request", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      });
    }
    if (err instanceof AppError) {
      return reply.code(err.status).send({ error: { code: err.code, message: err.message } });
    }
    if (err instanceof TMDBError) {
      if (err.httpStatus === 404) return reply.code(404).send({ error: { code: "not_found", message: "Title not found" } });
      app.log.error({ tmdb: err.message }, "TMDB upstream error");
      return reply.code(502).send({ error: { code: "upstream_error", message: "Movie database is unavailable, try again" } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply.code(status).send({ error: { code: "bad_request", message: (err as Error).message } });
    }
    app.log.error(err);
    return reply.code(500).send({ error: { code: "internal_error", message: "Something went wrong" } });
  });

  app.get("/health", async () => ({ ok: true }));
  authRoutes(app, { repo, secret: config.authSecret, limit: config.rateLimitPerMinute });

  // Everything below requires a valid bearer token.
  await app.register(async (secured) => {
    secured.decorateRequest("userId", "");
    secured.addHook("onRequest", async (req) => {
      const header = req.headers.authorization ?? "";
      const userId = header.startsWith("Bearer ") ? verifyToken(header.slice(7), config.authSecret) : null;
      if (!userId) throw new AppError(401, "unauthorized", "Missing or invalid token");
      req.userId = userId;
    });
    discoverRoutes(secured, { tmdb, repo });
    libraryRoutes(secured, { library });
  });

  void tmdb.refreshImageConfig(); // non-blocking; falls back to default CDN base
  return app;
}
