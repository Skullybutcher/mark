import type { FastifyInstance } from "fastify";
import type { LibraryService } from "../library/service.js";
import { libraryQuery, mediaParams, putBody } from "./schemas.js";

export function libraryRoutes(app: FastifyInstance, { library }: { library: LibraryService }) {
  app.get("/api/v1/library", async (req) => {
    const q = libraryQuery.parse(req.query);
    return library.list(req.userId, q);
  });

  app.put("/api/v1/library/:type/:id", async (req) => {
    const { type, id } = mediaParams.parse(req.params);
    const body = putBody.parse(req.body);
    return library.put(req.userId, type, id, body);
  });
}
