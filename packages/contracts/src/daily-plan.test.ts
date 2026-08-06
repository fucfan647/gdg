import { describe, expect, it } from "vitest";

import { DailyPlanSchema, GenerateDailyPlanRequestSchema } from "./daily-plan.js";

const validPlan = {
  plan_id: "pln_123e4567-e89b-12d3-a456-426614174000",
  student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
  date: "2026-08-07",
  timezone: "Asia/Ho_Chi_Minh",
  version: 1,
  plan_status: "NORMAL",
  total_study_minutes: 100,
  load_change_percent: 0,
  assumptions: ["Dùng khung giờ rảnh mặc định từ hồ sơ."],
  blocks: [
    {
      block_id: "blk_123e4567-e89b-12d3-a456-426614174000",
      start_time: "19:00",
      end_time: "19:50",
      subject_code: "MATH",
      subject: "Toán",
      topic: "Củng cố khoảng cách điểm hiện tại và mục tiêu",
      activity: "Ôn tập chủ động theo mục tiêu điểm",
      method: "ACTIVE_RECALL",
      expected_outcome: "Hoàn thành 10 lượt active recall và ghi lại 3 điểm chưa chắc.",
      intensity: "HIGH",
      break_after_minutes: 10,
      study_minutes: 50,
    },
    {
      block_id: "blk_223e4567-e89b-12d3-a456-426614174000",
      start_time: "20:00",
      end_time: "20:50",
      subject_code: "CHEMISTRY",
      subject: "Hóa học",
      topic: "Ôn lặp lại kiến thức đã học",
      activity: "Chữa lỗi và ghi lại điểm cần ôn",
      method: "LIGHT_REVIEW",
      expected_outcome: "Ghi lại 3 lỗi cần tránh trong phiên tiếp theo.",
      intensity: "LOW",
      break_after_minutes: 0,
      study_minutes: 50,
    },
  ],
  algorithm_version: "deterministic-gap-v1",
  source_profile_updated_at: "2026-08-06T06:00:00.000Z",
  created_at: "2026-08-06T07:00:00.000Z",
} as const;

describe("DailyPlanSchema", () => {
  it("accepts a feasible versioned daily plan", () => {
    expect(DailyPlanSchema.parse(validPlan)).toEqual(validPlan);
  });

  it("rejects a total that differs from its blocks", () => {
    expect(DailyPlanSchema.safeParse({ ...validPlan, total_study_minutes: 90 }).success).toBe(
      false,
    );
  });

  it("rejects a plan without the required review allocation", () => {
    const blocks = validPlan.blocks.map((block) => ({ ...block, method: "ACTIVE_RECALL" }));
    expect(DailyPlanSchema.safeParse({ ...validPlan, blocks }).success).toBe(false);
  });
});

describe("GenerateDailyPlanRequestSchema", () => {
  it("accepts a date with an optional study-minute cap", () => {
    expect(
      GenerateDailyPlanRequestSchema.parse({ date: "2026-08-07", available_minutes: 150 }),
    ).toEqual({ date: "2026-08-07", available_minutes: 150 });
  });

  it("rejects unknown planning inputs", () => {
    expect(GenerateDailyPlanRequestSchema.safeParse({ date: "2026-08-07", mood: 5 }).success).toBe(
      false,
    );
  });
});
