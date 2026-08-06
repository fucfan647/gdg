import { z } from "zod";

import { StudentProfileSchema } from "./student.js";

export const WellnessRiskLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export const WellnessPolicyVersionSchema = z.literal("wellness-rules-v1");
export const WellnessConsentVersionSchema = z.literal("wellness-consent-v1");
export const ImmediateSafetyConcernSchema = z.enum([
  "NONE",
  "SELF_HARM_OR_SUICIDE",
  "VIOLENCE_OR_UNSAFE",
  "MEDICAL_EMERGENCY",
]);

export const WellnessReasonCodeSchema = z.enum([
  "IMMEDIATE_SAFETY_CONCERN",
  "SLEEP_UNDER_6_HOURS",
  "STRESS_HIGH_ENERGY_LOW",
  "PHYSICAL_SYMPTOMS_AFFECT_LEARNING",
  "MISSED_SESSIONS_REPEATED",
  "WORKLOAD_OVER_120_PERCENT",
  "SLEEP_UNDER_7_HOURS",
  "STRESS_ELEVATED",
  "ENERGY_LOW",
  "MOOD_LOW",
  "MISSED_SESSION",
  "WORKLOAD_OVER_PLAN",
]);

export const CreateWellnessCheckInRequestSchema = z
  .object({
    request_id: z.uuid(),
    date: z.iso.date(),
    mood_1_5: z.number().int().min(1).max(5),
    stress_1_5: z.number().int().min(1).max(5),
    energy_1_5: z.number().int().min(1).max(5),
    sleep_hours: z.number().min(0).max(24).multipleOf(0.25),
    physical_symptoms_affect_learning: z.boolean(),
    missed_sessions_last_3d: z.number().int().min(0).max(20),
    planned_load_minutes_last_3d: z.number().int().min(0).max(2_160),
    actual_load_minutes_last_3d: z.number().int().min(0).max(2_160),
    immediate_safety_concern: ImmediateSafetyConcernSchema,
    consent: z
      .object({
        accepted: z.literal(true),
        version: WellnessConsentVersionSchema,
      })
      .strict(),
  })
  .strict();

export const WellnessPolicySchema = z
  .object({
    risk_level: WellnessRiskLevelSchema,
    plan_status: z.enum(["NORMAL", "REDUCED_LOAD", "RECOVERY", "URGENT_SAFETY"]),
    load_cap_percent: z.union([z.literal(0), z.literal(50), z.literal(80), z.literal(100)]),
    practice_access: z.enum(["STANDARD", "FOUNDATION_ONLY", "WITHHELD_FOR_SAFETY"]),
    escalation_required: z.boolean(),
    reason_codes: z.array(WellnessReasonCodeSchema).max(12),
    guidance_message: z.string().trim().min(1).max(1_000),
    recommended_actions: z.array(z.string().trim().min(1).max(320)).min(1).max(6),
    follow_up_questions: z.array(z.string().trim().min(1).max(320)).max(3),
    policy_version: WellnessPolicyVersionSchema,
    evaluated_at: z.iso.datetime(),
  })
  .strict();

export const WellnessCheckInSchema = z
  .object({
    check_in_id: z.string().regex(/^wci_[0-9a-f-]{36}$/),
    student_id: StudentProfileSchema.shape.student_id,
    request_id: CreateWellnessCheckInRequestSchema.shape.request_id,
    date: CreateWellnessCheckInRequestSchema.shape.date,
    mood_1_5: CreateWellnessCheckInRequestSchema.shape.mood_1_5,
    stress_1_5: CreateWellnessCheckInRequestSchema.shape.stress_1_5,
    energy_1_5: CreateWellnessCheckInRequestSchema.shape.energy_1_5,
    sleep_hours: CreateWellnessCheckInRequestSchema.shape.sleep_hours,
    physical_symptoms_affect_learning:
      CreateWellnessCheckInRequestSchema.shape.physical_symptoms_affect_learning,
    missed_sessions_last_3d: CreateWellnessCheckInRequestSchema.shape.missed_sessions_last_3d,
    planned_load_minutes_last_3d:
      CreateWellnessCheckInRequestSchema.shape.planned_load_minutes_last_3d,
    actual_load_minutes_last_3d:
      CreateWellnessCheckInRequestSchema.shape.actual_load_minutes_last_3d,
    immediate_safety_concern: CreateWellnessCheckInRequestSchema.shape.immediate_safety_concern,
    consent_version: WellnessConsentVersionSchema,
    policy: WellnessPolicySchema,
    created_at: z.iso.datetime(),
    expires_at: z.iso.datetime(),
  })
  .strict();

export const WellnessCheckInResponseSchema = z
  .object({
    check_in: WellnessCheckInSchema,
    replayed: z.boolean(),
  })
  .strict();

export const GetWellnessCheckInQuerySchema = z
  .object({
    date: z.iso.date(),
  })
  .strict();

export const WellnessCheckInNotFoundErrorResponseSchema = z
  .object({
    error: z.literal("WELLNESS_CHECK_IN_NOT_FOUND"),
    message: z.string(),
  })
  .strict();

export const WellnessCheckInConflictErrorResponseSchema = z
  .object({
    error: z.literal("WELLNESS_REQUEST_CONFLICT"),
    message: z.string(),
  })
  .strict();

export const WellnessSafetyGateErrorResponseSchema = z
  .object({
    error: z.literal("WITHHELD_FOR_SAFETY"),
    message: z.string(),
  })
  .strict();

export const DeleteWellnessCheckInsResponseSchema = z
  .object({
    deleted_count: z.number().int().min(0),
  })
  .strict();

export const ExportWellnessCheckInsResponseSchema = z
  .object({
    check_ins: z.array(WellnessCheckInSchema),
    exported_at: z.iso.datetime(),
  })
  .strict();

export type CreateWellnessCheckInRequest = z.infer<typeof CreateWellnessCheckInRequestSchema>;
export type WellnessPolicy = z.infer<typeof WellnessPolicySchema>;
export type WellnessCheckIn = z.infer<typeof WellnessCheckInSchema>;
