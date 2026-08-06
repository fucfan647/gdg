import {
  DailyPlanSchema,
  StudentProfileSchema,
  WellnessCheckInSchema,
} from "@smart-education/contracts";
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

function wellnessCheckIn(riskLevel: "MEDIUM" | "HIGH" | "URGENT") {
  return WellnessCheckInSchema.parse({
    check_in_id: "wci_123e4567-e89b-12d3-a456-426614174000",
    student_id: profile.student_id,
    request_id: "123e4567-e89b-12d3-a456-426614174000",
    date: "2026-08-07",
    mood_1_5: 2,
    stress_1_5: 4,
    energy_1_5: 2,
    sleep_hours: 5,
    physical_symptoms_affect_learning: false,
    missed_sessions_last_3d: 0,
    planned_load_minutes_last_3d: 300,
    actual_load_minutes_last_3d: 300,
    immediate_safety_concern: riskLevel === "URGENT" ? "VIOLENCE_OR_UNSAFE" : "NONE",
    consent_version: "wellness-consent-v1",
    policy: {
      risk_level: riskLevel,
      plan_status:
        riskLevel === "URGENT"
          ? "URGENT_SAFETY"
          : riskLevel === "HIGH"
            ? "RECOVERY"
            : "REDUCED_LOAD",
      load_cap_percent: riskLevel === "URGENT" ? 0 : riskLevel === "HIGH" ? 50 : 80,
      practice_access:
        riskLevel === "URGENT"
          ? "WITHHELD_FOR_SAFETY"
          : riskLevel === "HIGH"
            ? "FOUNDATION_ONLY"
            : "STANDARD",
      escalation_required: riskLevel === "URGENT",
      reason_codes: riskLevel === "URGENT" ? ["IMMEDIATE_SAFETY_CONCERN"] : ["SLEEP_UNDER_6_HOURS"],
      guidance_message: "Ưu tiên an toàn và phục hồi trước việc học.",
      recommended_actions: ["Nghỉ và báo cho người lớn đáng tin cậy."],
      follow_up_questions: [],
      policy_version: "wellness-rules-v1",
      evaluated_at: "2026-08-06T07:00:00.000Z",
    },
    created_at: "2026-08-06T07:00:00.000Z",
    expires_at: "2026-08-20T07:00:00.000Z",
  });
}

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

  it("reduces MEDIUM plans by 20 percent and ends with light review", () => {
    const plan = parseDraft(
      createDeterministicDailyPlan(
        profile,
        { date: "2026-08-07", available_minutes: 150 },
        wellnessCheckIn("MEDIUM"),
      ),
    );
    expect(plan).toMatchObject({
      plan_status: "REDUCED_LOAD",
      total_study_minutes: 120,
      load_change_percent: -20,
    });
    expect(plan.blocks.at(-1)?.method).toBe("LIGHT_REVIEW");
  });

  it("keeps a 20-minute MEDIUM review when the normal plan has only 25 minutes", () => {
    const plan = parseDraft(
      createDeterministicDailyPlan(
        profile,
        { date: "2026-08-07", available_minutes: 25 },
        wellnessCheckIn("MEDIUM"),
      ),
    );
    expect(plan).toMatchObject({
      plan_status: "REDUCED_LOAD",
      total_study_minutes: 20,
      load_change_percent: -20,
    });
  });

  it("turns a HIGH plan into low-intensity recovery work", () => {
    const plan = parseDraft(
      createDeterministicDailyPlan(
        profile,
        { date: "2026-08-07", available_minutes: 150 },
        wellnessCheckIn("HIGH"),
      ),
    );
    expect(plan).toMatchObject({
      plan_status: "RECOVERY",
      total_study_minutes: 75,
      load_change_percent: -50,
    });
    expect(plan.blocks.every((block) => block.intensity === "LOW")).toBe(true);
    expect(plan.blocks.every((block) => block.method === "LIGHT_REVIEW")).toBe(true);
    expect(
      plan.blocks.some((block) => block.study_minutes >= 15 && block.study_minutes <= 25),
    ).toBe(true);
  });

  it("withholds every learning block for URGENT safety", () => {
    const plan = parseDraft(
      createDeterministicDailyPlan(
        profile,
        { date: "2026-08-07", available_minutes: 150 },
        wellnessCheckIn("URGENT"),
      ),
    );
    expect(plan).toMatchObject({
      plan_status: "URGENT_SAFETY",
      total_study_minutes: 0,
      load_change_percent: -100,
      blocks: [],
    });
  });

  it("keeps every supported minute cap contract-valid under MEDIUM and HIGH policies", () => {
    for (let availableMinutes = 25; availableMinutes <= 720; availableMinutes += 1) {
      for (const riskLevel of ["MEDIUM", "HIGH"] as const) {
        try {
          parseDraft(
            createDeterministicDailyPlan(
              profile,
              { date: "2026-08-07", available_minutes: availableMinutes },
              wellnessCheckIn(riskLevel),
            ),
          );
        } catch (error) {
          throw new Error(`${riskLevel} ${availableMinutes} phút: ${String(error)}`);
        }
      }
    }
  });
});
