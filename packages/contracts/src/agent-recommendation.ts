import { z } from "zod";

import { AssessmentSubjectCodeSchema } from "./assessment.js";
import { DailyPlanBlockSchema, DailyPlanSchema } from "./daily-plan.js";
import { StudentProfileSchema } from "./student.js";

export const AgentRecommendationRequestSchema = z
  .object({
    request_id: z.uuid(),
    date: z.iso.date(),
    learning_goal: z.string().trim().min(1).max(500),
  })
  .strict();

export const AgentFocusTopicSchema = z
  .object({
    subject_code: AssessmentSubjectCodeSchema,
    skill_id: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/)
      .nullable(),
    priority_score: z.number().min(0).max(1),
    rationale: z.string().trim().min(1).max(320),
    suggested_activity: z.string().trim().min(1).max(240),
    evidence_basis: z.enum(["MASTERY", "GOAL_GAP", "PLAN"]),
  })
  .strict();

export const AgentPlanCommentarySchema = z
  .object({
    block_id: DailyPlanBlockSchema.shape.block_id,
    rationale: z.string().trim().min(1).max(320),
    coaching_prompt: z.string().trim().min(1).max(320),
  })
  .strict();

export const AgentRecommendationOutputSchema = z
  .object({
    focus_topics: z.array(AgentFocusTopicSchema).min(1).max(6),
    plan_commentary: z.array(AgentPlanCommentarySchema).max(12),
    tutor_message: z.string().trim().min(1).max(600),
    assumptions: z.array(z.string().trim().min(1).max(240)).max(5),
  })
  .strict();

export const AgentRecommendationOutputJsonSchema = z.toJSONSchema(AgentRecommendationOutputSchema);

export const AgentTokenUsageSchema = z
  .object({
    prompt_tokens: z.number().int().min(0).nullable(),
    candidate_tokens: z.number().int().min(0).nullable(),
    total_tokens: z.number().int().min(0).nullable(),
  })
  .strict();

export const AgentRecommendationSchema = z
  .object({
    recommendation_id: z.string().regex(/^rec_[0-9a-f-]{36}$/),
    request_id: AgentRecommendationRequestSchema.shape.request_id,
    student_id: StudentProfileSchema.shape.student_id,
    date: AgentRecommendationRequestSchema.shape.date,
    learning_goal: AgentRecommendationRequestSchema.shape.learning_goal,
    plan_id: DailyPlanSchema.shape.plan_id,
    plan_version: DailyPlanSchema.shape.version,
    prompt_version: z.literal("gemini-advisor-v1"),
    model_id: z.string().trim().min(1).max(128),
    model_version: z.string().trim().min(1).max(128),
    output: AgentRecommendationOutputSchema,
    token_usage: AgentTokenUsageSchema,
    generated_at: z.iso.datetime(),
  })
  .strict();

export const AgentRecommendationResponseSchema = z
  .object({
    recommendation: AgentRecommendationSchema,
    replayed: z.boolean(),
  })
  .strict();

export const AgentRecommendationConflictErrorResponseSchema = z
  .object({
    error: z.literal("RECOMMENDATION_REQUEST_CONFLICT"),
    message: z.string(),
  })
  .strict();

export const AgentProviderErrorResponseSchema = z
  .object({
    error: z.literal("AI_PROVIDER_ERROR"),
    message: z.string(),
  })
  .strict();

export const AgentInvalidOutputErrorResponseSchema = z
  .object({
    error: z.literal("AI_INVALID_OUTPUT"),
    message: z.string(),
  })
  .strict();

export type AgentRecommendationRequest = z.infer<typeof AgentRecommendationRequestSchema>;
export type AgentFocusTopic = z.infer<typeof AgentFocusTopicSchema>;
export type AgentPlanCommentary = z.infer<typeof AgentPlanCommentarySchema>;
export type AgentRecommendationOutput = z.infer<typeof AgentRecommendationOutputSchema>;
export type AgentTokenUsage = z.infer<typeof AgentTokenUsageSchema>;
export type AgentRecommendation = z.infer<typeof AgentRecommendationSchema>;
