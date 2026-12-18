import { z } from "zod";

export const mediaType = z.enum(["movie", "tv"]);
export const page = z.coerce.number().int().min(1).max(500).default(1); // TMDB hard cap
export const tmdbId = z.coerce.number().int().positive();
export const boolStr = z.enum(["true", "false"]).transform((v) => v === "true");

export const homeQuery = z.object({ type: mediaType, page });
export const searchQuery = z.object({ q: z.string().trim().max(200).default(""), page });
export const mediaParams = z.object({ type: mediaType, id: tmdbId });

export const libraryQuery = z.object({
  status: z.enum(["watchlist", "watched", "any"]),
  type: mediaType.optional(),
  liked: boolStr.optional(),
  page,
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const putBody = z
  .object({
    status: z.enum(["none", "watchlist", "watched"]).optional(),
    is_liked: z.boolean().optional(),
  })
  .refine((b) => b.status !== undefined || b.is_liked !== undefined, {
    message: "Provide status and/or is_liked",
  });
