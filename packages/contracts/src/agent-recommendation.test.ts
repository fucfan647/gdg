import { describe, expect, it } from "vitest";

import {
  AgentRecommendationOutputSchema,
  AgentRecommendationRequestSchema,
  AgentRecommendationResponseSchema,
} from "./agent-recommendation.js";

const output = {
  focus_topics: [
    {
      subject_code: "MATH",
      skill_id: "MATH_DERIVATIVE_01",
      priority_score: 0.9,
      rationale: "Mastery hiện tại còn thấp và mục tiêu điểm còn chênh lệch.",
      suggested_activity: "Làm một lượt active recall về quy tắc đạo hàm.",
      evidence_basis: "MASTERY",
    },
  ],
  plan_commentary: [
    {
      block_id: "blk_123e4567-e89b-12d3-a456-426614174000",
      rationale: "Block này trực tiếp hỗ trợ mục tiêu đạo hàm.",
      coaching_prompt: "Trước khi làm bài, hãy tự viết lại ba quy tắc cần dùng.",
    },
  ],
  tutor_message: "Ưu tiên hiểu chắc quy tắc trước khi tăng tốc độ làm bài.",
  assumptions: ["Mastery chỉ phản ánh các lần làm bài đã được ghi nhận."],
} as const;

describe("agent recommendation contracts", () => {
  it("accepts an idempotent request and a complete response", () => {
    expect(
      AgentRecommendationRequestSchema.parse({
        request_id: "123e4567-e89b-12d3-a456-426614174000",
        date: "2026-08-07",
        learning_goal: "Củng cố đạo hàm",
      }).learning_goal,
    ).toBe("Củng cố đạo hàm");

    expect(
      AgentRecommendationResponseSchema.parse({
        recommendation: {
          recommendation_id: "rec_123e4567-e89b-12d3-a456-426614174000",
          request_id: "123e4567-e89b-12d3-a456-426614174000",
          student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
          date: "2026-08-07",
          learning_goal: "Củng cố đạo hàm",
          plan_id: "pln_123e4567-e89b-12d3-a456-426614174000",
          plan_version: 2,
          prompt_version: "gemini-advisor-v1",
          model_id: "gemini-3.6-flash",
          model_version: "gemini-3.6-flash-001",
          output,
          token_usage: { prompt_tokens: 120, candidate_tokens: 80, total_tokens: 200 },
          generated_at: "2026-08-06T10:00:00.000Z",
        },
        replayed: false,
      }).recommendation.output.focus_topics[0]?.skill_id,
    ).toBe("MATH_DERIVATIVE_01");
  });

  it("rejects unbounded text and fields outside the model contract", () => {
    expect(
      AgentRecommendationRequestSchema.safeParse({
        request_id: "123e4567-e89b-12d3-a456-426614174000",
        date: "2026-08-07",
        learning_goal: "",
      }).success,
    ).toBe(false);

    expect(
      AgentRecommendationOutputSchema.safeParse({
        ...output,
        schedule_changes: [{ start_time: "23:30" }],
      }).success,
    ).toBe(false);
  });
});
