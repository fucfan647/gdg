import {
  CreateStudentRequestSchema,
  CreateStudentResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import type { StudentStore } from "./student-store.js";

export function registerStudentRoutes(app: FastifyInstance, studentStore: StudentStore) {
  app.post("/v1/students", async (request, reply) => {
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

    const student = await studentStore.create(result.data);
    return reply.code(201).send(CreateStudentResponseSchema.parse({ student }));
  });
}
