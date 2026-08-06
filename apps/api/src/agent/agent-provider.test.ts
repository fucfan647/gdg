import { AgentRecommendationOutputSchema } from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";
import { AGENT_SYSTEM_PROMPT } from "./agent-prompt.js";
import {
  type AgentAcademicContext,
  AgentInvalidOutputError,
  AgentProviderError,
  createGeminiAgentProvider,
} from "./agent-provider.js";

const context: AgentAcademicContext = {
  date: "2026-08-07",
  learning_goal: "Củng cố đạo hàm",
  profile: {
    grade: 12,
    timezone: "Asia/Ho_Chi_Minh",
    exam_year: 2027,
    subject_goals: [
      { subject_code: "MATH", subject_name: "Toán", current_score: 7, target_score: 9 },
    ],
  },
  plan: {
    plan_id: "pln_123e4567-e89b-12d3-a456-426614174000",
    version: 1,
    plan_status: "NORMAL",
    total_study_minutes: 50,
    blocks: [
      {
        block_id: "blk_123e4567-e89b-12d3-a456-426614174000",
        subject_code: "MATH",
        subject: "Toán",
        topic: "Đạo hàm",
        activity: "Ôn quy tắc",
        method: "ACTIVE_RECALL",
        expected_outcome: "Nhớ đúng quy tắc",
        intensity: "MEDIUM",
        study_minutes: 50,
      },
    ],
  },
  mastery: [
    {
      skill_id: "MATH_DERIVATIVE_01",
      subject_code: "MATH",
      probability: 0.42,
      uncertainty: 0.8,
      evidence_count: 1,
    },
  ],
};

const output = AgentRecommendationOutputSchema.parse({
  focus_topics: [
    {
      subject_code: "MATH",
      skill_id: "MATH_DERIVATIVE_01",
      priority_score: 0.9,
      rationale: "Mastery còn thấp.",
      suggested_activity: "Tự viết lại quy tắc đạo hàm.",
      evidence_basis: "MASTERY",
    },
  ],
  plan_commentary: [],
  tutor_message: "Hãy ưu tiên hiểu quy tắc.",
  assumptions: [],
});

describe("Gemini agent provider", () => {
  it("requests structured JSON and records model usage", async () => {
    const generateContent = vi.fn(async () => ({
      text: JSON.stringify(output),
      modelVersion: "gemini-3.6-flash-001",
      usageMetadata: {
        promptTokenCount: 100,
        candidatesTokenCount: 40,
        totalTokenCount: 140,
      },
    }));
    const provider = createGeminiAgentProvider(
      { models: { generateContent } } as never,
      "gemini-3.6-flash",
    );

    const result = await provider.generateRecommendation(context);

    expect(result.output).toEqual(output);
    expect(result.tokenUsage.total_tokens).toBe(140);
    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-3.6-flash",
        contents: JSON.stringify(context),
        config: expect.objectContaining({
          systemInstruction: AGENT_SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseJsonSchema: expect.any(Object),
        }),
      }),
    );
  });

  it("rejects malformed model output", async () => {
    const provider = createGeminiAgentProvider(
      { models: { generateContent: vi.fn(async () => ({ text: "not-json" })) } } as never,
      "gemini-3.6-flash",
    );

    await expect(provider.generateRecommendation(context)).rejects.toBeInstanceOf(
      AgentInvalidOutputError,
    );
  });

  it("maps SDK failures to a provider error", async () => {
    const provider = createGeminiAgentProvider(
      {
        models: { generateContent: vi.fn(async () => Promise.reject(new Error("network"))) },
      } as never,
      "gemini-3.6-flash",
    );

    await expect(provider.generateRecommendation(context)).rejects.toBeInstanceOf(
      AgentProviderError,
    );
  });
});
