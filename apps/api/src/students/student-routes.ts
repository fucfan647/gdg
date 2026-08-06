import {
  CreateStudentRequestSchema,
  StudentProfileConflictErrorResponseSchema,
  StudentProfileNotFoundErrorResponseSchema,
  StudentProfileResponseSchema,
  UpdateStudentRequestSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import { authenticateRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import { StudentAlreadyExistsError, type StudentStore } from "./student-store.js";

export async function registerStudentRoutes(
  app: FastifyInstance,
  studentStore: StudentStore,
  authVerifier: AuthVerifier,
) {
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
      const authUserId = await authenticateRequest(request, reply, authVerifier);
      if (!authUserId) {
        return reply;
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

      try {
        const student = await studentStore.create(authUserId, result.data);
        return reply.code(201).send(StudentProfileResponseSchema.parse({ student }));
      } catch (error) {
        if (error instanceof StudentAlreadyExistsError) {
          return reply.code(409).send(
            StudentProfileConflictErrorResponseSchema.parse({
              error: "PROFILE_ALREADY_EXISTS",
              message: "Tài khoản này đã có hồ sơ học tập.",
            }),
          );
        }
        throw error;
      }
    },
  );

  app.get("/v1/students/me", async (request, reply) => {
    const authUserId = await authenticateRequest(request, reply, authVerifier);
    if (!authUserId) {
      return reply;
    }

    const student = await studentStore.getByAuthUserId(authUserId);
    if (!student) {
      return reply.code(404).send(
        StudentProfileNotFoundErrorResponseSchema.parse({
          error: "PROFILE_NOT_FOUND",
          message: "Tài khoản này chưa có hồ sơ học tập.",
        }),
      );
    }

    return reply.send(StudentProfileResponseSchema.parse({ student }));
  });

  app.patch(
    "/v1/students/me",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const authUserId = await authenticateRequest(request, reply, authVerifier);
      if (!authUserId) {
        return reply;
      }

      const result = UpdateStudentRequestSchema.safeParse(request.body);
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

      const student = await studentStore.update(authUserId, result.data);
      if (!student) {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Tài khoản này chưa có hồ sơ học tập.",
          }),
        );
      }

      return reply.send(StudentProfileResponseSchema.parse({ student }));
    },
  );
}
