import {
  DailyPlanNotFoundErrorResponseSchema,
  DailyPlanResponseSchema,
  GenerateDailyPlanRequestSchema,
  GetDailyPlanQuerySchema,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import { authenticateRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "../students/student-store.js";
import type { WellnessStore } from "../wellness/wellness-store.js";
import type { DailyPlanStore } from "./daily-plan-store.js";
import { createDeterministicDailyPlan } from "./deterministic-planner.js";

export async function registerDailyPlanRoutes(
  app: FastifyInstance,
  studentStore: StudentStore,
  dailyPlanStore: DailyPlanStore,
  wellnessStore: WellnessStore,
  authVerifier: AuthVerifier,
) {
  app.post(
    "/v1/plans/daily",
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

      const result = GenerateDailyPlanRequestSchema.safeParse(request.body);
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

      const profile = await studentStore.getByAuthUserId(authUserId);
      if (!profile) {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hãy tạo hồ sơ học tập trước khi lập kế hoạch.",
          }),
        );
      }

      const plan = await dailyPlanStore.createCurrent(
        authUserId,
        createDeterministicDailyPlan(
          profile,
          result.data,
          await wellnessStore.getForDate(authUserId, result.data.date),
        ),
      );
      if (!plan) {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hồ sơ học tập không còn tồn tại.",
          }),
        );
      }

      return reply.code(201).send(DailyPlanResponseSchema.parse({ plan }));
    },
  );

  app.get("/v1/plans/daily", async (request, reply) => {
    const authUserId = await authenticateRequest(request, reply, authVerifier);
    if (!authUserId) {
      return reply;
    }

    const result = GetDailyPlanQuerySchema.safeParse(request.query);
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

    const plan = await dailyPlanStore.getCurrent(authUserId, result.data.date);
    if (!plan) {
      return reply.code(404).send(
        DailyPlanNotFoundErrorResponseSchema.parse({
          error: "PLAN_NOT_FOUND",
          message: "Chưa có kế hoạch hiện hành cho ngày đã chọn.",
        }),
      );
    }

    return reply.send(DailyPlanResponseSchema.parse({ plan }));
  });
}
