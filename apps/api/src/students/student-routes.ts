import rateLimit from "@fastify/rate-limit";
import {
  AuthenticationErrorResponseSchema,
  CreateStudentRequestSchema,
  CreateStudentResponseSchema,
  RateLimitErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "./student-store.js";

export async function registerStudentRoutes(
  app: FastifyInstance,
  studentStore: StudentStore,
  authVerifier: AuthVerifier,
) {
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () =>
      RateLimitErrorResponseSchema.parse({
        statusCode: 429,
        error: "RATE_LIMITED",
        message: "Quá nhiều yêu cầu. Hãy thử lại sau một phút.",
      }),
  });

  app.post(
    "/v1/students",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const authorization = request.headers.authorization;
      const [scheme, idToken, extraPart] = authorization?.split(" ") ?? [];

      if (scheme !== "Bearer" || !idToken || extraPart) {
        return reply.code(401).send(
          AuthenticationErrorResponseSchema.parse({
            error: "UNAUTHENTICATED",
            message: "Yêu cầu cần Firebase ID token hợp lệ.",
          }),
        );
      }

      let authUserId: string;
      try {
        ({ userId: authUserId } = await authVerifier.verifyIdToken(idToken));
      } catch {
        return reply.code(401).send(
          AuthenticationErrorResponseSchema.parse({
            error: "UNAUTHENTICATED",
            message: "Firebase ID token không hợp lệ hoặc đã hết hạn.",
          }),
        );
      }

      const result = CreateStudentRequestSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: result.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );
      }

      const student = await studentStore.create(authUserId, result.data);
      return reply.code(201).send(CreateStudentResponseSchema.parse({ student }));
    },
  );
}
