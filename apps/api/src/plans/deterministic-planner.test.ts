import { DailyPlanSchema, StudentProfileSchema } from "@smart-education/contracts";
import { describe, expect, it } from "vitest";

import { createDeterministicDailyPlan } from "./deterministic-planner.js";

const profile = StudentProfileSchema.parse({
  student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
  grade: 12,
  timezone: "Asia/Ho_Chi_Minh",
  available_time_windows: [{ start: "19:00", end: "22:00" }],
  target_sleep_window: { start: "23:00", end: "06:30" },
  admissions_goal: {
    exam_year: 2027,
    target_total_score: 27,
    subject_goals: [
      {
        subject_code: "MATH",
        subject_name: "Toán",
        current_score: 7.4,
        target_score: 9,
      },
      {
        subject_code: "PHYSICS",
        subject_name: "Vật lý",
        current_score: 8.1,
        target_score: 9,
      },
      {
        subject_code: "CHEMISTRY",
        subject_name: "Hóa học",
        current_score: 7,
        target_score: 9,
      },
    ],
  },
  created_at: "2026-08-06T06:00:00.000Z",
  updated_at: "2026-08-06T06:00:00.000Z",
});

function parseDraft(draft: ReturnType<typeof createDeterministicDailyPlan>) {
  return DailyPlanSchema.parse({
    ...draft,
    plan_id: "pln_123e4567-e89b-12d3-a456-426614174000",
    student_id: profile.student_id,
    version: 1,
    blocks: draft.blocks.map((block, index) => ({
      ...block,
      block_id: `blk_${index + 1}23e4567-e89b-12d3-a456-426614174000`,
    })),
    created_at: "2026-08-06T07:00:00.000Z",
  });
}

describe("createDeterministicDailyPlan", () => {
  it("builds a feasible 150-minute plan with required breaks and review", () => {
    const draft = createDeterministicDailyPlan(profile, {
      date: "2026-08-07",
      available_minutes: 150,
    });
    const plan = parseDraft(draft);

    expect(plan.total_study_minutes).toBe(150);
    expect(plan.blocks.map((block) => block.study_minutes)).toEqual([50, 50, 50]);
    expect(plan.blocks.map((block) => block.break_after_minutes)).toEqual([10, 15, 0]);
    expect(plan.blocks.map((block) => block.start_time)).toEqual(["19:00", "20:00", "21:05"]);
    expect(plan.blocks.at(-1)?.method).toBe("LIGHT_REVIEW");
    expect(new Set(plan.blocks.map((block) => block.subject_code)).size).toBe(3);
  });

  it("removes availability that overlaps the target sleep window", () => {
    const draft = createDeterministicDailyPlan(
      {
        ...profile,
        available_time_windows: [{ start: "05:00", end: "08:00" }],
      },
      { date: "2026-08-07" },
    );
    const plan = parseDraft(draft);

    expect(plan.blocks[0]?.start_time).toBe("06:30");
    expect(plan.assumptions).toContain("Đã loại trừ phần khung giờ rảnh trùng với khung giờ ngủ.");
  });

  it("keeps a short multi-window plan within the per-subject allocation cap", () => {
    const draft = createDeterministicDailyPlan(
      {
        ...profile,
        available_time_windows: [
          { start: "07:00", end: "07:50" },
          { start: "19:00", end: "19:25" },
        ],
      },
      { date: "2026-08-07", available_minutes: 70 },
    );
    const plan = parseDraft(draft);

    expect(plan.total_study_minutes).toBeLessThanOrEqual(70);
    expect(plan.blocks).toHaveLength(2);
  });

  it("returns the same schedule for the same profile and request", () => {
    const request = { date: "2026-08-07", available_minutes: 150 } as const;
    expect(createDeterministicDailyPlan(profile, request)).toEqual(
      createDeterministicDailyPlan(profile, request),
    );
  });

  it("keeps every supported minute cap contract-valid", () => {
    for (let availableMinutes = 25; availableMinutes <= 720; availableMinutes += 1) {
      parseDraft(
        createDeterministicDailyPlan(profile, {
          date: "2026-08-07",
          available_minutes: availableMinutes,
        }),
      );
    }
  });

  it("returns an empty safe plan when sleep removes every usable window", () => {
    const draft = createDeterministicDailyPlan(
      {
        ...profile,
        available_time_windows: [{ start: "23:00", end: "23:30" }],
      },
      { date: "2026-08-07" },
    );
    const plan = parseDraft(draft);

    expect(plan.total_study_minutes).toBe(0);
    expect(plan.blocks).toEqual([]);
  });
});
