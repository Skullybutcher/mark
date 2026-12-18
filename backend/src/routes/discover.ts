import type { FastifyInstance } from "fastify";
import type { LibraryRepo } from "../library/repo.js";
import { stateKey } from "../library/repo.js";
import { NO_STATE } from "../tmdb/mappers.js";
import type { Page } from "../tmdb/service.js";
import type { TmdbService } from "../tmdb/service.js";
import type { MediaCard } from "../types.js";
import { homeQuery, mediaParams, searchQuery } from "./schemas.js";

interface Deps {
  tmdb: TmdbService;
  repo: LibraryRepo;
}

export function discoverRoutes(app: FastifyInstance, { tmdb, repo }: Deps) {
  const merge = (userId: string, p: Page<MediaCard>): Page<MediaCard> => {
    const states = repo.getStates(userId, p.items);
    return { ...p, items: p.items.map((i) => ({ ...i, user: states.get(stateKey(i.media_type, i.tmdb_id)) ?? NO_STATE })) };
  };

  app.get("/api/v1/home", async (req) => {
    const q = homeQuery.parse(req.query);
    return merge(req.userId, await tmdb.trending(q.type, q.page));
  });

  app.get("/api/v1/search", async (req) => {
    const q = searchQuery.parse(req.query);
    return merge(req.userId, await tmdb.search(q.q, q.page));
  });

  app.get("/api/v1/media/:type/:id", async (req) => {
    const { type, id } = mediaParams.parse(req.params);
    const { detail, snapshot } = await tmdb.detail(type, id);
    const row = repo.get(req.userId, type, id);
    if (row) {
      repo.refreshSnapshot(req.userId, type, id, snapshot); // keep library banners fresh
      detail.user = { status: row.status, is_liked: !!row.is_liked };
    }
    return detail;
  });

  // Lazy trailer lookup for search/list cards, which don't carry video data.
  app.get("/api/v1/media/:type/:id/trailer", async (req) => {
    const { type, id } = mediaParams.parse(req.params);
    return { trailer: await tmdb.trailer(type, id) };
  });
}
