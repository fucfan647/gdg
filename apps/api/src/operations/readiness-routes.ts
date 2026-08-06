import { ReadinessResponseSchema } from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

export async function registerReadinessRoutes(
  app: FastifyInstance,
  checkDatabase: () => Promise<void>,
) {
  app.get("/ready", async (request, reply) => {
    try {
      await checkDatabase();
      return reply.send(
        ReadinessResponseSchema.parse({
          status: "ready",
          service: "api",
          checks: { database: "ok" },
          timestamp: new Date().toISOString(),
        }),
      );
    } catch (error) {
      request.log.error(
        {
          event: "service.readiness.failed",
          request_id: request.id,
          dependency: "database",
          error_type: error instanceof Error ? error.name : "UnknownError",
        },
        "Service readiness check failed.",
      );
      return reply.code(503).send(
        ReadinessResponseSchema.parse({
          status: "not_ready",
          service: "api",
          checks: { database: "error" },
          timestamp: new Date().toISOString(),
        }),
      );
    }
  });
}
