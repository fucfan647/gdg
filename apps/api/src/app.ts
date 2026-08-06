import { randomUUID } from "node:crypto";

import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { HealthResponseSchema, RateLimitErrorResponseSchema } from "@smart-education/contracts";
import Fastify, { type FastifyServerOptions, LogController } from "fastify";

export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify({
    genReqId: () => randomUUID(),
    logController: new LogController({ disableRequestLogging: true }),
    ...options,
  });

  app.addHook("onRequest", async (request, reply) => {
    reply.header("x-request-id", request.id);
  });
  app.addHook("onError", async (request, _reply, error) => {
    request.log.error(
      {
        event: "http.request.failed",
        request_id: request.id,
        method: request.method,
        route: request.routeOptions.url,
        status_code: error.statusCode ?? 500,
        error_type: error.name,
      },
      "HTTP request failed.",
    );
  });
  app.addHook("onResponse", async (request, reply) => {
    request.log.info(
      {
        event: "http.request.completed",
        request_id: request.id,
        method: request.method,
        route: request.routeOptions.url,
        status_code: reply.statusCode,
        latency_ms: Math.round(reply.elapsedTime),
      },
      "HTTP request completed.",
    );
  });

  await app.register(cors, {
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  });
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () =>
      RateLimitErrorResponseSchema.parse({
        statusCode: 429,
        error: "RATE_LIMITED",
        message: "Quá nhiều yêu cầu. Hãy thử lại sau một phút.",
      }),
  });

  app.get("/health", async () =>
    HealthResponseSchema.parse({
      status: "ok",
      service: "api",
      timestamp: new Date().toISOString(),
    }),
  );

  return app;
}
