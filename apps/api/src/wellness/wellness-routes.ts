import { createHash } from "node:crypto";

import {
  CreateWellnessCheckInRequestSchema,
  DeleteWellnessCheckInsResponseSchema,
  ExportWellnessCheckInsResponseSchema,
  GetWellnessCheckInQuerySchema,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
  WellnessCheckInConflictErrorResponseSchema,
  WellnessCheckInNotFoundErrorResponseSchema,
  WellnessCheckInResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import { authenticateRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "../students/student-store.js";
import { evaluateWellnessCheckIn } from "./wellness-policy.js";
import type { WellnessStore } from "./wellness-store.js";

export async function registerWellnessRoutes(
  app: FastifyInstance,
  studentStore: StudentStore,
  wellnessStore: WellnessStore,
  authVerifier: AuthVerifier,
) {
  app.post(
    "/v1/wellness/check-ins",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const authUserId = await authenticateRequest(request, reply, authVerifier);
      if (!authUserId) return reply;

      const parsed = CreateWellnessCheckInRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );
      }
      if (!(await studentStore.getByAuthUserId(authUserId))) {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hãy tạo hồ sơ học tập trước khi check-in.",
          }),
        );
      }

      const inputHash = createHash("sha256")
        .update(
          JSON.stringify({
            date: parsed.data.date,
            mood_1_5: parsed.data.mood_1_5,
            stress_1_5: parsed.data.stress_1_5,
            energy_1_5: parsed.data.energy_1_5,
            sleep_hours: parsed.data.sleep_hours,
            physical_symptoms_affect_learning: parsed.data.physical_symptoms_affect_learning,
            missed_sessions_last_3d: parsed.data.missed_sessions_last_3d,
            planned_load_minutes_last_3d: parsed.data.planned_load_minutes_last_3d,
            actual_load_minutes_last_3d: parsed.data.actual_load_minutes_last_3d,
            immediate_safety_concern: parsed.data.immediate_safety_concern,
            consent: parsed.data.consent,
          }),
        )
        .digest("hex");
      const outcome = await wellnessStore.create(
        authUserId,
        parsed.data,
        inputHash,
        evaluateWellnessCheckIn(parsed.data),
      );
      if (outcome.kind === "not_found") {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hồ sơ học tập không còn tồn tại.",
          }),
        );
      }
      if (outcome.kind === "conflict") {
        return reply.code(409).send(
          WellnessCheckInConflictErrorResponseSchema.parse({
            error: "WELLNESS_REQUEST_CONFLICT",
            message: "request_id này đã được dùng cho một nội dung check-in khác.",
          }),
        );
      }
      if (
        outcome.kind === "created" &&
        (outcome.checkIn.policy.risk_level === "HIGH" ||
          outcome.checkIn.policy.risk_level === "URGENT")
      ) {
        request.log.warn(
          {
            event: "wellness.safety.escalated",
            request_id: request.id,
            risk_level: outcome.checkIn.policy.risk_level,
            policy_version: outcome.checkIn.policy.policy_version,
          },
          "Wellness safety policy escalated.",
        );
      }
      return reply.code(outcome.kind === "created" ? 201 : 200).send(
        WellnessCheckInResponseSchema.parse({
          check_in: outcome.checkIn,
          replayed: outcome.kind === "replayed",
        }),
      );
    },
  );

  app.get("/v1/wellness/check-ins", async (request, reply) => {
    const authUserId = await authenticateRequest(request, reply, authVerifier);
    if (!authUserId) return reply;
    const parsed = GetWellnessCheckInQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send(
        ValidationErrorResponseSchema.parse({
          error: "INVALID_REQUEST",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        }),
      );
    }
    const checkIn = await wellnessStore.getForDate(authUserId, parsed.data.date);
    if (!checkIn) {
      return reply.code(404).send(
        WellnessCheckInNotFoundErrorResponseSchema.parse({
          error: "WELLNESS_CHECK_IN_NOT_FOUND",
          message: "Không tìm thấy check-in còn hiệu lực cho ngày này.",
        }),
      );
    }
    return reply.send(WellnessCheckInResponseSchema.parse({ check_in: checkIn, replayed: false }));
  });

  app.get("/v1/wellness/check-ins/export", async (request, reply) => {
    const authUserId = await authenticateRequest(request, reply, authVerifier);
    if (!authUserId) return reply;
    const checkIns = await wellnessStore.listActive(authUserId);
    if (checkIns === null) {
      return reply.code(404).send(
        StudentProfileNotFoundErrorResponseSchema.parse({
          error: "PROFILE_NOT_FOUND",
          message: "Tài khoản này chưa có hồ sơ học tập.",
        }),
      );
    }
    return reply.send(
      ExportWellnessCheckInsResponseSchema.parse({
        check_ins: checkIns,
        exported_at: new Date().toISOString(),
      }),
    );
  });

  app.delete("/v1/wellness/check-ins", async (request, reply) => {
    const authUserId = await authenticateRequest(request, reply, authVerifier);
    if (!authUserId) return reply;
    const deletedCount = await wellnessStore.deleteAll(authUserId);
    if (deletedCount === null) {
      return reply.code(404).send(
        StudentProfileNotFoundErrorResponseSchema.parse({
          error: "PROFILE_NOT_FOUND",
          message: "Tài khoản này chưa có hồ sơ học tập.",
        }),
      );
    }
    return reply.send(DeleteWellnessCheckInsResponseSchema.parse({ deleted_count: deletedCount }));
  });
}
