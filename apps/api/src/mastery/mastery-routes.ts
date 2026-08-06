import {
  GetMasteryQuerySchema,
  MasteryResponseSchema,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import { authenticateRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { MasteryStore } from "./mastery-store.js";

export async function registerMasteryRoutes(
  app: FastifyInstance,
  masteryStore: MasteryStore,
  authVerifier: AuthVerifier,
) {
  app.get("/v1/mastery", async (request, reply) => {
    const authUserId = await authenticateRequest(request, reply, authVerifier);
    if (!authUserId) {
      return reply;
    }

    const parsedQuery = GetMasteryQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return reply.code(400).send(
        ValidationErrorResponseSchema.parse({
          error: "INVALID_REQUEST",
          issues: parsedQuery.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        }),
      );
    }

    const mastery = await masteryStore.getByAuthUserId(authUserId, parsedQuery.data.subject_code);
    if (!mastery) {
      return reply.code(404).send(
        StudentProfileNotFoundErrorResponseSchema.parse({
          error: "PROFILE_NOT_FOUND",
          message: "Hãy tạo hồ sơ học tập trước khi xem mastery.",
        }),
      );
    }

    return reply.send(
      MasteryResponseSchema.parse({ model_version: "elo-fractional-v1", items: mastery }),
    );
  });
}
