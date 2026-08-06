import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { HealthResponseSchema, RateLimitErrorResponseSchema } from "@smart-education/contracts";
import Fastify, { type FastifyServerOptions } from "fastify";

export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);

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
