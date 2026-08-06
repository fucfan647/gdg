import { z } from "zod";

import { AssessmentSubjectCodeSchema } from "./assessment.js";

export const MasteryModelVersionSchema = z.literal("elo-fractional-v1");

export const MasteryStateSchema = z
  .object({
    student_id: z.string().regex(/^stu_[0-9a-f-]{36}$/),
    skill_id: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/),
    subject_code: AssessmentSubjectCodeSchema,
    probability: z.number().min(0.05).max(0.98),
    uncertainty: z.number().min(0.05).max(1),
    evidence_count: z.number().int().min(1),
    last_seen_at: z.iso.datetime(),
    model_version: MasteryModelVersionSchema,
    updated_at: z.iso.datetime(),
  })
  .strict();

export const GetMasteryQuerySchema = z
  .object({
    subject_code: AssessmentSubjectCodeSchema.optional(),
  })
  .strict();

export const MasteryResponseSchema = z
  .object({
    model_version: MasteryModelVersionSchema,
    items: z.array(MasteryStateSchema).max(500),
  })
  .strict();

export type MasteryState = z.infer<typeof MasteryStateSchema>;
