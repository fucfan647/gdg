import { createHash } from "node:crypto";

import {
  AgentInvalidOutputErrorResponseSchema,
  AgentProviderErrorResponseSchema,
  AgentRecommendationConflictErrorResponseSchema,
  AgentRecommendationRequestSchema,
  AgentRecommendationResponseSchema,
  DailyPlanNotFoundErrorResponseSchema,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
  WellnessSafetyGateErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance } from "fastify";

import { authenticateRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { MasteryStore } from "../mastery/mastery-store.js";
import type { DailyPlanStore } from "../plans/daily-plan-store.js";
import type { StudentStore } from "../students/student-store.js";
import { validateAgentRecommendation } from "./agent-policy.js";
import {
  type AgentAcademicContext,
  AgentInvalidOutputError,
  type AgentProvider,
  AgentProviderError,
} from "./agent-provider.js";
import type { AgentRecommendationStore } from "./agent-store.js";

export async function registerAgentRoutes(
  app: FastifyInstance,
  studentStore: StudentStore,
  dailyPlanStore: DailyPlanStore,
  masteryStore: MasteryStore,
  recommendationStore: AgentRecommendationStore,
  provider: AgentProvider,
  authVerifier: AuthVerifier,
) {
  app.post(
    "/v1/agent/recommendations",
    {
      config: {
        rateLimit: {
          max: 3,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const authUserId = await authenticateRequest(request, reply, authVerifier);
      if (!authUserId) {
        return reply;
      }

      const parsedRequest = AgentRecommendationRequestSchema.safeParse(request.body);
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
            message: "Hãy tạo hồ sơ học tập trước khi dùng cố vấn AI.",
          }),
        );
      }

      const plan = await dailyPlanStore.getCurrent(authUserId, parsedRequest.data.date);
      if (!plan) {
        return reply.code(404).send(
          DailyPlanNotFoundErrorResponseSchema.parse({
            error: "PLAN_NOT_FOUND",
            message: "Hãy tạo kế hoạch hiện hành cho ngày đã chọn trước khi dùng cố vấn AI.",
          }),
        );
      }
      if (plan.plan_status === "URGENT_SAFETY") {
        return reply.code(409).send(
          WellnessSafetyGateErrorResponseSchema.parse({
            error: "WITHHELD_FOR_SAFETY",
            message:
              "Cố vấn AI tạm dừng vì check-in hiện tại cần ưu tiên an toàn và hỗ trợ từ người lớn đáng tin cậy.",
          }),
        );
      }

      const mastery = await masteryStore.getByAuthUserId(authUserId);
      if (!mastery) {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hồ sơ học tập không còn tồn tại.",
          }),
        );
      }

      const context: AgentAcademicContext = {
        date: parsedRequest.data.date,
        learning_goal: parsedRequest.data.learning_goal,
        profile: {
          grade: profile.grade,
          timezone: profile.timezone,
          exam_year: profile.admissions_goal.exam_year,
          subject_goals: profile.admissions_goal.subject_goals.map((goal) => ({
            subject_code: goal.subject_code,
            subject_name: goal.subject_name,
            current_score: goal.current_score,
            target_score: goal.target_score,
          })),
        },
        plan: {
          plan_id: plan.plan_id,
          version: plan.version,
          plan_status: plan.plan_status,
          total_study_minutes: plan.total_study_minutes,
          blocks: plan.blocks.map((block) => ({
            block_id: block.block_id,
            subject_code: block.subject_code,
            subject: block.subject,
            topic: block.topic,
            activity: block.activity,
            method: block.method,
            expected_outcome: block.expected_outcome,
            intensity: block.intensity,
            study_minutes: block.study_minutes,
          })),
        },
        mastery: mastery.map((state) => ({
          skill_id: state.skill_id,
          subject_code: state.subject_code,
          probability: state.probability,
          uncertainty: state.uncertainty,
          evidence_count: state.evidence_count,
        })),
      };
      const inputHash = createHash("sha256").update(JSON.stringify(context)).digest("hex");

      const existing = await recommendationStore.getByRequestId(
        authUserId,
        parsedRequest.data.request_id,
      );
      if (existing) {
        if (existing.inputHash !== inputHash) {
          return reply.code(409).send(
            AgentRecommendationConflictErrorResponseSchema.parse({
              error: "RECOMMENDATION_REQUEST_CONFLICT",
              message: "request_id đã được dùng với dữ liệu đầu vào khác.",
            }),
          );
        }
        return reply.send(
          AgentRecommendationResponseSchema.parse({
            recommendation: existing.recommendation,
            replayed: true,
          }),
        );
      }

      let generated: Awaited<ReturnType<AgentProvider["generateRecommendation"]>>;
      const generationStartedAt = Date.now();
      try {
        generated = await provider.generateRecommendation(context);
        validateAgentRecommendation(generated.output, profile, plan, mastery);
      } catch (error) {
        if (error instanceof AgentInvalidOutputError) {
          request.log.warn(
            {
              event: "agent.output.validation_failed",
              request_id: request.id,
              operation_request_id: parsedRequest.data.request_id,
              plan_id: plan.plan_id,
              prompt_version: "gemini-advisor-v1",
              latency_ms: Date.now() - generationStartedAt,
            },
            "Agent output failed semantic validation.",
          );
          return reply.code(502).send(
            AgentInvalidOutputErrorResponseSchema.parse({
              error: "AI_INVALID_OUTPUT",
              message: "Gemini trả về khuyến nghị không phù hợp với dữ liệu học tập hiện hành.",
            }),
          );
        }
        if (error instanceof AgentProviderError) {
          request.log.warn(
            {
              event: "agent.provider.failed",
              request_id: request.id,
              operation_request_id: parsedRequest.data.request_id,
              plan_id: plan.plan_id,
              prompt_version: "gemini-advisor-v1",
              latency_ms: Date.now() - generationStartedAt,
            },
            "Agent provider request failed.",
          );
          return reply.code(502).send(
            AgentProviderErrorResponseSchema.parse({
              error: "AI_PROVIDER_ERROR",
              message: "Không thể kết nối Gemini. Hãy thử lại sau.",
            }),
          );
        }
        throw error;
      }

      const created = await recommendationStore.create(authUserId, {
        request: parsedRequest.data,
        studentId: profile.student_id,
        planId: plan.plan_id,
        planVersion: plan.version,
        inputHash,
        context,
        output: generated.output,
        modelId: generated.modelId,
        modelVersion: generated.modelVersion,
        tokenUsage: generated.tokenUsage,
      });

      if (created.kind === "not_found") {
        return reply.code(404).send(
          StudentProfileNotFoundErrorResponseSchema.parse({
            error: "PROFILE_NOT_FOUND",
            message: "Hồ sơ học tập không còn tồn tại.",
          }),
        );
      }
      if (created.kind === "conflict") {
        return reply.code(409).send(
          AgentRecommendationConflictErrorResponseSchema.parse({
            error: "RECOMMENDATION_REQUEST_CONFLICT",
            message: "request_id đã được dùng với dữ liệu đầu vào khác.",
          }),
        );
      }

      request.log.info(
        {
          event: "agent.generation.completed",
          request_id: request.id,
          operation_request_id: parsedRequest.data.request_id,
          plan_id: plan.plan_id,
          prompt_version: "gemini-advisor-v1",
          model_id: generated.modelId,
          model_version: generated.modelVersion,
          prompt_tokens: generated.tokenUsage.prompt_tokens,
          candidate_tokens: generated.tokenUsage.candidate_tokens,
          total_tokens: generated.tokenUsage.total_tokens,
          latency_ms: Date.now() - generationStartedAt,
          persistence_outcome: created.kind,
        },
        "Agent generation completed.",
      );

      return reply.code(created.kind === "created" ? 201 : 200).send(
        AgentRecommendationResponseSchema.parse({
          recommendation: created.recommendation,
          replayed: created.kind === "replayed",
        }),
      );
    },
  );
}
