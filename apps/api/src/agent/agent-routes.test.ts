import {
  type AgentRecommendation,
  AgentRecommendationOutputSchema,
  AgentRecommendationResponseSchema,
  DailyPlanSchema,
  MasteryStateSchema,
  StudentProfileSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { MasteryStore } from "../mastery/mastery-store.js";
import type { DailyPlanStore } from "../plans/daily-plan-store.js";
import type { StudentStore } from "../students/student-store.js";
import { type AgentProvider, AgentProviderError } from "./agent-provider.js";
import { registerAgentRoutes } from "./agent-routes.js";
import type { AgentRecommendationStore } from "./agent-store.js";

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
        current_score: 8,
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
  version: 2,
  plan_status: "NORMAL",
  total_study_minutes: 50,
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
      method: "LIGHT_REVIEW",
      expected_outcome: "Nhớ đúng quy tắc",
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

const output = AgentRecommendationOutputSchema.parse({
  focus_topics: [
    {
      subject_code: "MATH",
      skill_id: "MATH_DERIVATIVE_01",
      priority_score: 0.9,
      rationale: "Mastery còn thấp so với mục tiêu.",
      suggested_activity: "Tự viết lại các quy tắc đạo hàm.",
      evidence_basis: "MASTERY",
    },
  ],
  plan_commentary: [
    {
      block_id: plan.blocks[0]?.block_id,
      rationale: "Block ôn nhẹ phù hợp để củng cố quy tắc.",
      coaching_prompt: "Viết quy tắc trước khi xem lại ghi chú.",
    },
  ],
  tutor_message: "Tập trung vào độ chính xác trước tốc độ.",
  assumptions: ["Mastery dựa trên một evidence đã ghi nhận."],
});

const authVerifier: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({
    userId: "firebase-user-123",
    isContentReviewer: false,
  })),
};

function studentStore(): StudentStore {
  return {
    create: vi.fn(),
    getByAuthUserId: vi.fn(async () => profile),
    update: vi.fn(),
  };
}

function planStore(current: typeof plan | null = plan): DailyPlanStore {
  return {
    createCurrent: vi.fn(),
    getCurrent: vi.fn(async () => current),
  };
}

function masteryStore(): MasteryStore {
  return { getByAuthUserId: vi.fn(async () => mastery) };
}

function provider(result = output): AgentProvider {
  return {
    generateRecommendation: vi.fn(async () => ({
      output: result,
      modelId: "gemini-3.6-flash",
      modelVersion: "gemini-3.6-flash-001",
      tokenUsage: { prompt_tokens: 100, candidate_tokens: 50, total_tokens: 150 },
    })),
  };
}

function recommendationFromInput(request: {
  request_id: string;
  date: string;
  learning_goal: string;
}): AgentRecommendation {
  return {
    recommendation_id: "rec_123e4567-e89b-12d3-a456-426614174000",
    request_id: request.request_id,
    student_id: profile.student_id,
    date: request.date,
    learning_goal: request.learning_goal,
    plan_id: plan.plan_id,
    plan_version: plan.version,
    prompt_version: "gemini-advisor-v1",
    model_id: "gemini-3.6-flash",
    model_version: "gemini-3.6-flash-001",
    output,
    token_usage: { prompt_tokens: 100, candidate_tokens: 50, total_tokens: 150 },
    generated_at: "2026-08-06T10:00:00.000Z",
  };
}

describe("POST /v1/agent/recommendations", () => {
  const requestBody = {
    request_id: "123e4567-e89b-12d3-a456-426614174000",
    date: "2026-08-07",
    learning_goal: "Củng cố đạo hàm",
  };

  it("creates one grounded recommendation and replays the same request", async () => {
    let saved: Awaited<ReturnType<AgentRecommendationStore["getByRequestId"]>> = null;
    const store: AgentRecommendationStore = {
      getByRequestId: vi.fn(async () => saved),
      create: vi.fn<AgentRecommendationStore["create"]>(async (_authUserId, input) => {
        const recommendation = recommendationFromInput(input.request);
        saved = { inputHash: input.inputHash, recommendation };
        return { kind: "created", recommendation };
      }),
    };
    const agentProvider = provider();
    const app = await buildApp();
    await registerAgentRoutes(
      app,
      studentStore(),
      planStore(),
      masteryStore(),
      store,
      agentProvider,
      authVerifier,
    );

    const created = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    const replayed = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(created.statusCode).toBe(201);
    expect(AgentRecommendationResponseSchema.parse(created.json()).replayed).toBe(false);
    expect(replayed.statusCode).toBe(200);
    expect(AgentRecommendationResponseSchema.parse(replayed.json()).replayed).toBe(true);
    expect(agentProvider.generateRecommendation).toHaveBeenCalledTimes(1);
    const academicContext = vi.mocked(agentProvider.generateRecommendation).mock.calls[0]?.[0];
    expect(academicContext).not.toHaveProperty("student_id");
    expect(academicContext?.profile).not.toHaveProperty("target_sleep_window");
    expect(academicContext?.profile).not.toHaveProperty("available_time_windows");
  });

  it("requires a current deterministic plan", async () => {
    const agentProvider = provider();
    const store: AgentRecommendationStore = {
      getByRequestId: vi.fn(),
      create: vi.fn(),
    };
    const app = await buildApp();
    await registerAgentRoutes(
      app,
      studentStore(),
      planStore(null),
      masteryStore(),
      store,
      agentProvider,
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "PLAN_NOT_FOUND" });
    expect(agentProvider.generateRecommendation).not.toHaveBeenCalled();
  });

  it("does not call Gemini when the current plan is gated for urgent safety", async () => {
    const agentProvider = provider();
    const store: AgentRecommendationStore = {
      getByRequestId: vi.fn(),
      create: vi.fn(),
    };
    const app = await buildApp();
    await registerAgentRoutes(
      app,
      studentStore(),
      planStore({
        ...plan,
        plan_status: "URGENT_SAFETY",
        total_study_minutes: 0,
        load_change_percent: -100,
        blocks: [],
      }),
      masteryStore(),
      store,
      agentProvider,
      authVerifier,
    );
    const response = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: "WITHHELD_FOR_SAFETY" });
    expect(agentProvider.generateRecommendation).not.toHaveBeenCalled();
  });

  it("rejects model output with an invented skill before persistence", async () => {
    const invalidOutput = AgentRecommendationOutputSchema.parse({
      ...output,
      focus_topics: [{ ...output.focus_topics[0], skill_id: "MATH_INVENTED_01" }],
    });
    const store: AgentRecommendationStore = {
      getByRequestId: vi.fn(async () => null),
      create: vi.fn(),
    };
    const app = await buildApp();
    await registerAgentRoutes(
      app,
      studentStore(),
      planStore(),
      masteryStore(),
      store,
      provider(invalidOutput),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(502);
    expect(response.json()).toMatchObject({ error: "AI_INVALID_OUTPUT" });
    expect(store.create).not.toHaveBeenCalled();
  });

  it("rejects reusing request_id with changed input", async () => {
    const agentProvider = provider();
    const store: AgentRecommendationStore = {
      getByRequestId: vi.fn(async () => ({
        inputHash: "different-input-hash",
        recommendation: recommendationFromInput(requestBody),
      })),
      create: vi.fn(),
    };
    const app = await buildApp();
    await registerAgentRoutes(
      app,
      studentStore(),
      planStore(),
      masteryStore(),
      store,
      agentProvider,
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: "RECOMMENDATION_REQUEST_CONFLICT" });
    expect(agentProvider.generateRecommendation).not.toHaveBeenCalled();
  });

  it("returns an explicit provider error without persisting", async () => {
    const failingProvider: AgentProvider = {
      generateRecommendation: vi.fn(async () => {
        throw new AgentProviderError();
      }),
    };
    const store: AgentRecommendationStore = {
      getByRequestId: vi.fn(async () => null),
      create: vi.fn(),
    };
    const app = await buildApp();
    await registerAgentRoutes(
      app,
      studentStore(),
      planStore(),
      masteryStore(),
      store,
      failingProvider,
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/agent/recommendations",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(502);
    expect(response.json()).toMatchObject({ error: "AI_PROVIDER_ERROR" });
    expect(store.create).not.toHaveBeenCalled();
  });
});
