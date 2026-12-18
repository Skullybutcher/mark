import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { signToken } from "../auth.js";
import type { LibraryRepo } from "../library/repo.js";

export function authRoutes(app: FastifyInstance, deps: { repo: LibraryRepo; secret: string; limit: number }) {
  // Frictionless onboarding: the app calls this once and stores the token in expo-secure-store.
  // Real accounts (Apple/Google sign-in) can later "claim" this user id.
  app.post(
    "/api/v1/auth/anonymous",
    { config: { rateLimit: deps.limit ? { max: 10, timeWindow: "1 minute" } : false } },
    async (_req, reply) => {
      const userId = crypto.randomUUID();
      deps.repo.createUser(userId, new Date().toISOString());
      return reply.code(201).send({ user_id: userId, token: signToken(userId, deps.secret) });
    },
  );
}
