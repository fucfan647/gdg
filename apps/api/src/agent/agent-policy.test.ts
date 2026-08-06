import {
  AgentRecommendationOutputSchema,
  DailyPlanSchema,
  MasteryStateSchema,
  StudentProfileSchema,
} from "@smart-education/contracts";
import { describe, expect, it } from "vitest";

import { validateAgentRecommendation } from "./agent-policy.js";
import { AgentInvalidOutputError } from "./agent-provider.js";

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
      { subject_code: "MATH", subject_name: "Toán", current_score: 7, target_score: 9 },
      {
        subject_code: "PHYSICS",
        subject_name: "Vật lý",
        current_score: 7,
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

const plan = DailyPlanSchema.parse({
  plan_id: "pln_123e4567-e89b-12d3-a456-426614174000",
  student_id: profile.student_id,
  date: "2026-08-07",
  timezone: profile.timezone,
  version: 1,
  plan_status: "NORMAL",
  total_study_minutes: 100,
  load_change_percent: 0,
  assumptions: [],
  blocks: [
    {
      block_id: "blk_123e4567-e89b-12d3-a456-426614174000",
      start_time: "19:00",
      end_time: "19:50",
      subject_code: "MATH",
      subject: "Toán",
      topic: "Đạo hàm",
      activity: "Ôn quy tắc",
      method: "ACTIVE_RECALL",
      expected_outcome: "Nhớ đúng quy tắc",
      intensity: "MEDIUM",
      break_after_minutes: 10,
      study_minutes: 50,
    },
    {
      block_id: "blk_223e4567-e89b-12d3-a456-426614174000",
      start_time: "20:00",
      end_time: "20:50",
      subject_code: "PHYSICS",
      subject: "Vật lý",
      topic: "Dao động",
      activity: "Ôn công thức",
      method: "SPACED_REPETITION",
      expected_outcome: "Nhớ đúng công thức",
      intensity: "LOW",
      break_after_minutes: 0,
      study_minutes: 50,
    },
  ],
  algorithm_version: "deterministic-gap-v1",
  source_profile_updated_at: profile.updated_at,
  created_at: "2026-08-06T07:00:00.000Z",
});

const mastery = [
  MasteryStateSchema.parse({
    student_id: profile.student_id,
    skill_id: "MATH_DERIVATIVE_01",
    subject_code: "MATH",
    probability: 0.42,
    uncertainty: 0.8,
    evidence_count: 1,
    last_seen_at: "2026-08-06T08:00:00.000Z",
    model_version: "elo-fractional-v1",
    updated_at: "2026-08-06T08:00:00.000Z",
  }),
];

const validOutput = AgentRecommendationOutputSchema.parse({
  focus_topics: [
    {
      subject_code: "MATH",
      skill_id: "MATH_DERIVATIVE_01",
      priority_score: 0.9,
      rationale: "Mastery còn thấp.",
      suggested_activity: "Ôn quy tắc đạo hàm.",
      evidence_basis: "MASTERY",
    },
    {
      subject_code: "PHYSICS",
      skill_id: null,
      priority_score: 0.6,
      rationale: "Kế hoạch có block ôn dao động.",
      suggested_activity: "Tự nhắc lại công thức.",
      evidence_basis: "PLAN",
    },
  ],
  plan_commentary: [
    {
      block_id: plan.blocks[0]?.block_id,
      rationale: "Block khớp trọng tâm cần củng cố.",
      coaching_prompt: "Hãy viết quy tắc trước khi xem ghi chú.",
    },
  ],
  tutor_message: "Bắt đầu từ điểm yếu có evidence rõ nhất.",
  assumptions: [],
});

describe("agent semantic policy", () => {
  it("accepts IDs grounded in the current academic context", () => {
    expect(() => validateAgentRecommendation(validOutput, profile, plan, mastery)).not.toThrow();
  });

  it("rejects invented skills and blocks", () => {
    const inventedSkill = AgentRecommendationOutputSchema.parse({
      ...validOutput,
      focus_topics: [{ ...validOutput.focus_topics[0], skill_id: "MATH_INVENTED_01" }],
    });
    const inventedBlock = AgentRecommendationOutputSchema.parse({
      ...validOutput,
      plan_commentary: [
        {
          ...validOutput.plan_commentary[0],
          block_id: "blk_323e4567-e89b-12d3-a456-426614174000",
        },
      ],
    });

    expect(() => validateAgentRecommendation(inventedSkill, profile, plan, mastery)).toThrow(
      AgentInvalidOutputError,
    );
    expect(() => validateAgentRecommendation(inventedBlock, profile, plan, mastery)).toThrow(
      AgentInvalidOutputError,
    );
  });

  it("rejects duplicated or incorrectly ordered focus topics", () => {
    const duplicate = AgentRecommendationOutputSchema.parse({
      ...validOutput,
      focus_topics: [validOutput.focus_topics[0], validOutput.focus_topics[0]],
    });
    const wrongOrder = AgentRecommendationOutputSchema.parse({
      ...validOutput,
      focus_topics: [...validOutput.focus_topics].reverse(),
    });

    expect(() => validateAgentRecommendation(duplicate, profile, plan, mastery)).toThrow(
      AgentInvalidOutputError,
    );
    expect(() => validateAgentRecommendation(wrongOrder, profile, plan, mastery)).toThrow(
      AgentInvalidOutputError,
    );
  });
});
