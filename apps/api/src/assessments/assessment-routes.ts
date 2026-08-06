import {
  AssessmentConflictErrorResponseSchema,
  AssessmentIdParamsSchema,
  AssessmentNotFoundErrorResponseSchema,
  CreatePracticeAssessmentRequestSchema,
  PracticeAssessmentResponseSchema,
  StudentProfileNotFoundErrorResponseSchema,
  SubmitAssessmentRequestSchema,
  SubmitAssessmentResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import { authenticateRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "../students/student-store.js";
import type { WellnessStore } from "../wellness/wellness-store.js";
import type { AssessmentStore } from "./assessment-store.js";

export async function registerAssessmentRoutes(
  app: FastifyInstance,
  studentStore: StudentStore,
  assessmentStore: AssessmentStore,
  wellnessStore: WellnessStore,
  authVerifier: AuthVerifier,
) {
  app.post(
    "/v1/assessments/practice",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const authUserId = await authenticateRequest(request, reply, authVerifier);
      if (!authUserId) {
        return reply;
      }

      const parsedRequest = CreatePracticeAssessmentRequestSchema.safeParse(request.body);
      if (!parsedRequest.success) {
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: parsedRequest.error.issues.map((issue) => ({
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
            message: "Hãy tạo hồ sơ học tập trước khi bắt đầu bài đánh giá.",
          }),
        );
      }

      const currentDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: profile.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const wellnessCheckIn = await wellnessStore.getForDate(authUserId, currentDate);
      if (wellnessCheckIn?.policy.risk_level === "URGENT") {
        const response = PracticeAssessmentResponseSchema.parse({
          retrieval_status: "WITHHELD_FOR_SAFETY",
          selection_policy: "wellness-foundation-80-20-v1",
          assessment: null,
        });
        request.log.warn(
          {
            event: "assessment.retrieval.completed",
            request_id: request.id,
            retrieval_set_id: null,
            retrieval_status: response.retrieval_status,
            selection_policy: response.selection_policy,
            question_count: 0,
            latency_ms: 0,
          },
          "Assessment retrieval withheld by safety policy.",
        );
        return reply.send(response);
      }
      const foundationOnly = wellnessCheckIn?.policy.risk_level === "HIGH";
      const assessmentInput = foundationOnly
        ? {
            ...parsedRequest.data,
            difficulty_min: Math.min(parsedRequest.data.difficulty_min, 3),
            difficulty_max: Math.min(parsedRequest.data.difficulty_max, 3),
          }
        : parsedRequest.data;
      const retrievalStartedAt = Date.now();
      const result = await assessmentStore.createPractice(
        authUserId,
        assessmentInput,
        foundationOnly ? "FOUNDATION_ONLY" : "STANDARD",
      );
      if (!result) {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hồ sơ học tập không còn tồn tại.",
          }),
        );
      }

      const response = PracticeAssessmentResponseSchema.parse(result);
      request.log.info(
        {
          event: "assessment.retrieval.completed",
          request_id: request.id,
          retrieval_set_id: response.assessment?.assessment_id ?? null,
          retrieval_status: response.retrieval_status,
          selection_policy: response.selection_policy,
          question_count: response.assessment?.items.length ?? 0,
          latency_ms: Date.now() - retrievalStartedAt,
        },
        "Assessment retrieval completed.",
      );
      return reply.code(response.retrieval_status === "OK" ? 201 : 200).send(response);
    },
  );

  app.post(
    "/v1/assessments/:assessment_id/submissions",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const authUserId = await authenticateRequest(request, reply, authVerifier);
      if (!authUserId) {
        return reply;
      }

      const parsedParams = AssessmentIdParamsSchema.safeParse(request.params);
      const parsedRequest = SubmitAssessmentRequestSchema.safeParse(request.body);
      if (!parsedParams.success || !parsedRequest.success) {
        const issues = [
          ...(parsedParams.success ? [] : parsedParams.error.issues),
          ...(parsedRequest.success ? [] : parsedRequest.error.issues),
        ];
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );
      }

      const outcome = await assessmentStore.submit(
        authUserId,
        parsedParams.data.assessment_id,
        parsedRequest.data,
      );
      if (outcome.kind === "not_found") {
        return reply.code(404).send(
          AssessmentNotFoundErrorResponseSchema.parse({
            error: "ASSESSMENT_NOT_FOUND",
            message: "Không tìm thấy bài đánh giá đang thuộc tài khoản này.",
          }),
        );
      }
      if (outcome.kind === "conflict") {
        return reply.code(409).send(
          AssessmentConflictErrorResponseSchema.parse({
            error: "ASSESSMENT_ALREADY_SUBMITTED",
            message: "Bài đánh giá đã được nộp bằng một submission_id khác.",
          }),
        );
      }
      if (outcome.kind === "invalid") {
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: [{ path: "responses", message: outcome.message }],
          }),
        );
      }

      return reply.code(outcome.kind === "created" ? 201 : 200).send(
        SubmitAssessmentResponseSchema.parse({
          result: outcome.result,
          replayed: outcome.kind === "replayed",
        }),
      );
    },
  );
}
