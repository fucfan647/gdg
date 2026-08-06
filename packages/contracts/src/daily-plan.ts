import { z } from "zod";

import { StudentProfileSchema } from "./student.js";

const TimeOfDaySchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Thời gian phải có định dạng HH:mm.");

function timeToMinutes(value: string) {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

export const PlanMethodSchema = z.enum([
  "ACTIVE_RECALL",
  "SPACED_REPETITION",
  "GUIDED_EXAMPLE",
  "TIMED_PRACTICE",
  "ERROR_REVIEW",
  "INTERLEAVING",
  "LIGHT_REVIEW",
]);

export const DailyPlanBlockSchema = z
  .object({
    block_id: z.string().regex(/^blk_[0-9a-f-]{36}$/),
    start_time: TimeOfDaySchema,
    end_time: TimeOfDaySchema,
    subject_code: z.enum(["MATH", "PHYSICS", "CHEMISTRY"]),
    subject: z.string().trim().min(1).max(64),
    topic: z.string().trim().min(1).max(160),
    activity: z.string().trim().min(1).max(240),
    method: PlanMethodSchema,
    expected_outcome: z.string().trim().min(1).max(240),
    intensity: z.enum(["LOW", "MEDIUM", "HIGH"]),
    break_after_minutes: z.number().int().min(0).max(30),
    study_minutes: z.number().int().min(15).max(50),
  })
  .superRefine((block, context) => {
    if (timeToMinutes(block.end_time) - timeToMinutes(block.start_time) !== block.study_minutes) {
      context.addIssue({
        code: "custom",
        path: ["end_time"],
        message: "Khoảng thời gian block phải bằng study_minutes.",
      });
    }
  });

export const DailyPlanSchema = z
  .object({
    plan_id: z.string().regex(/^pln_[0-9a-f-]{36}$/),
    student_id: StudentProfileSchema.shape.student_id,
    date: z.iso.date(),
    timezone: z.string(),
    version: z.number().int().min(1),
    plan_status: z.enum(["NORMAL", "REDUCED_LOAD", "RECOVERY", "URGENT_SAFETY"]),
    total_study_minutes: z.number().int().min(0).max(720),
    load_change_percent: z.number().int().min(-100).max(50),
    assumptions: z.array(z.string().trim().min(1).max(240)).max(5),
    blocks: z.array(DailyPlanBlockSchema).max(12),
    algorithm_version: z.enum(["deterministic-gap-v1", "deterministic-wellness-v2"]),
    source_wellness_check_in_id: z
      .string()
      .regex(/^wci_[0-9a-f-]{36}$/)
      .nullable()
      .optional(),
    wellness_policy_version: z.literal("wellness-rules-v1").nullable().optional(),
    source_profile_updated_at: z.iso.datetime(),
    created_at: z.iso.datetime(),
  })
  .superRefine((plan, context) => {
    const totalStudyMinutes = plan.blocks.reduce((total, block) => total + block.study_minutes, 0);
    if (totalStudyMinutes !== plan.total_study_minutes) {
      context.addIssue({
        code: "custom",
        path: ["total_study_minutes"],
        message: "Tổng phút của các block phải bằng total_study_minutes.",
      });
    }

    const sortedBlocks = [...plan.blocks].sort(
      (left, right) => timeToMinutes(left.start_time) - timeToMinutes(right.start_time),
    );
    for (let index = 1; index < sortedBlocks.length; index += 1) {
      const previous = sortedBlocks[index - 1];
      const current = sortedBlocks[index];
      if (
        previous &&
        current &&
        timeToMinutes(current.start_time) <
          timeToMinutes(previous.end_time) + previous.break_after_minutes
      ) {
        context.addIssue({
          code: "custom",
          path: ["blocks", index, "start_time"],
          message: "Các block học phải giữ đủ thời gian nghỉ đã khai báo.",
        });
      }
    }

    if (plan.total_study_minutes > 0) {
      const reviewMinutes = plan.blocks
        .filter((block) =>
          ["SPACED_REPETITION", "ERROR_REVIEW", "LIGHT_REVIEW"].includes(block.method),
        )
        .reduce((total, block) => total + block.study_minutes, 0);
      if (reviewMinutes / plan.total_study_minutes < 0.1) {
        context.addIssue({
          code: "custom",
          path: ["blocks"],
          message: "Kế hoạch phải dành ít nhất 10% thời gian cho ôn lặp lại.",
        });
      }
    }

    if (plan.blocks.length > 1) {
      const minutesBySubject = new Map<string, number>();
      for (const block of plan.blocks) {
        minutesBySubject.set(
          block.subject_code,
          (minutesBySubject.get(block.subject_code) ?? 0) + block.study_minutes,
        );
      }
      for (const minutes of minutesBySubject.values()) {
        if (minutes / plan.total_study_minutes > 0.55) {
          context.addIssue({
            code: "custom",
            path: ["blocks"],
            message: "Không môn nào được chiếm quá 55% thời gian học trong ngày.",
          });
        }
      }
    }
  });

export const GenerateDailyPlanRequestSchema = z
  .object({
    date: z.iso.date(),
    available_minutes: z.number().int().min(25).max(720).optional(),
  })
  .strict();

export const GetDailyPlanQuerySchema = z
  .object({
    date: z.iso.date(),
  })
  .strict();

export const DailyPlanResponseSchema = z.object({
  plan: DailyPlanSchema,
});

export const DailyPlanNotFoundErrorResponseSchema = z.object({
  error: z.literal("PLAN_NOT_FOUND"),
  message: z.string(),
});

export type DailyPlan = z.infer<typeof DailyPlanSchema>;
export type DailyPlanBlock = z.infer<typeof DailyPlanBlockSchema>;
export type GenerateDailyPlanRequest = z.infer<typeof GenerateDailyPlanRequestSchema>;
