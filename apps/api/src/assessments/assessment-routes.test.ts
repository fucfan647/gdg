import {
  AssessmentSubmissionResultSchema,
  PracticeAssessmentResponseSchema,
  StudentProfileSchema,
  SubmitAssessmentResponseSchema,
  ValidationErrorResponseSchema,
  WellnessCheckInSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "../students/student-store.js";
import type { WellnessStore } from "../wellness/wellness-store.js";
import { registerAssessmentRoutes } from "./assessment-routes.js";
import type { AssessmentStore } from "./assessment-store.js";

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

const practice = PracticeAssessmentResponseSchema.parse({
  retrieval_status: "OK",
  selection_policy: "mastery-70-20-10-v1",
  assessment: {
    assessment_id: "asm_123e4567-e89b-12d3-a456-426614174000",
    student_id: profile.student_id,
    status: "IN_PROGRESS",
    subject_code: "MATH",
    items: [
      {
        assessment_item_id: "itm_123e4567-e89b-12d3-a456-426614174000",
        question_id: "que_123e4567-e89b-12d3-a456-426614174000",
        source_id: "src_123e4567-e89b-12d3-a456-426614174000",
        parent_context: null,
        subject_code: "MATH",
        subject: "Toán",
        topic: "Đạo hàm",
        skill_id: "MATH_DERIVATIVE_01",
        question_type: "MCQ_SINGLE",
        difficulty: 3,
        stem: "Chọn kết quả đúng.",
        options: ["0", "1", "2", "3"],
        statements: [],
        answer_format: "Chọn một đáp án.",
        estimated_minutes: 2,
        selection_bucket: "TARGET",
        mastery_probability: 0.42,
        selection_reason: "Câu APPROVED môn Toán, độ khó 3; khớp bộ lọc 1–5.",
        source_citation: "Nguồn nội bộ đã duyệt, câu 1.",
        explanation_preview: "Kiểm tra quy tắc đạo hàm cơ bản.",
        solution_available: true,
      },
    ],
    created_at: "2026-08-06T08:00:00.000Z",
  },
});

const submissionResult = AssessmentSubmissionResultSchema.parse({
  assessment_id: practice.assessment?.assessment_id,
  status: "SUBMITTED",
  submission_id: "123e4567-e89b-12d3-a456-426614174000",
  auto_score: 1,
  auto_max_score: 1,
  pending_review_count: 0,
  attempts: [
    {
      attempt_id: "att_123e4567-e89b-12d3-a456-426614174000",
      assessment_item_id: practice.assessment?.items[0]?.assessment_item_id,
      question_id: practice.assessment?.items[0]?.question_id,
      grading_status: "CORRECT",
      score: 1,
      max_score: 1,
      solution: {
        kind: "MCQ_SINGLE",
        correct_option_index: 1,
        explanation_steps: ["Áp dụng quy tắc đạo hàm."],
        common_traps: [],
      },
    },
  ],
  submitted_at: "2026-08-06T08:05:00.000Z",
});

const authVerifier: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({
    userId: "firebase-user-123",
    isContentReviewer: false,
  })),
};

function createStudentStore(getByAuthUserId: StudentStore["getByAuthUserId"]): StudentStore {
  return {
    create: vi.fn(),
    getByAuthUserId,
    update: vi.fn(),
  };
}

function createAssessmentStore(overrides: Partial<AssessmentStore> = {}): AssessmentStore {
  return {
    createPractice: vi.fn(async () => practice),
    submit: vi.fn<AssessmentStore["submit"]>(async () => ({
      kind: "created",
      result: submissionResult,
    })),
    ...overrides,
  };
}

function createWellnessStore(riskLevel: "LOW" | "HIGH" | "URGENT" | null = null): WellnessStore {
  const checkIn =
    riskLevel === null
      ? null
      : WellnessCheckInSchema.parse({
          check_in_id: "wci_123e4567-e89b-12d3-a456-426614174000",
          student_id: profile.student_id,
          request_id: "123e4567-e89b-12d3-a456-426614174000",
          date: "2026-08-06",
          mood_1_5: 3,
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
                  : "NORMAL",
            load_cap_percent: riskLevel === "URGENT" ? 0 : riskLevel === "HIGH" ? 50 : 100,
            practice_access:
              riskLevel === "URGENT"
                ? "WITHHELD_FOR_SAFETY"
                : riskLevel === "HIGH"
                  ? "FOUNDATION_ONLY"
                  : "STANDARD",
            escalation_required: riskLevel === "URGENT",
            reason_codes:
              riskLevel === "URGENT"
                ? ["IMMEDIATE_SAFETY_CONCERN"]
                : riskLevel === "HIGH"
                  ? ["SLEEP_UNDER_6_HOURS"]
                  : [],
            guidance_message: "Ưu tiên an toàn và phục hồi.",
            recommended_actions: ["Nghỉ ngơi."],
            follow_up_questions: [],
            policy_version: "wellness-rules-v1",
            evaluated_at: "2026-08-06T07:00:00.000Z",
          },
          created_at: "2026-08-06T07:00:00.000Z",
          expires_at: "2026-08-20T07:00:00.000Z",
        });
  return {
    create: vi.fn(),
    getForDate: vi.fn(async () => checkIn),
    listActive: vi.fn(),
    deleteAll: vi.fn(),
    purgeExpired: vi.fn(),
  };
}

describe("POST /v1/assessments/practice", () => {
  it("creates a practice assessment without leaking private answers", async () => {
    const createPractice = vi.fn(async () => practice);
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({ createPractice }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/practice",
      headers: { authorization: "Bearer valid-token" },
      payload: { subject_code: "MATH", question_count: 5 },
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    const parsed = PracticeAssessmentResponseSchema.parse(response.json());
    expect(parsed.assessment?.items[0]).not.toHaveProperty("answer_private");
    expect(createPractice).toHaveBeenCalledWith(
      "firebase-user-123",
      expect.objectContaining({ subject_code: "MATH", difficulty_min: 1, difficulty_max: 5 }),
      "STANDARD",
    );
  });

  it("returns an explicit empty result when no approved question matches", async () => {
    const emptyResult = PracticeAssessmentResponseSchema.parse({
      retrieval_status: "NO_VERIFIED_QUESTION",
      selection_policy: "mastery-70-20-10-v1",
      assessment: null,
    });
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({ createPractice: vi.fn(async () => emptyResult) }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/practice",
      headers: { authorization: "Bearer valid-token" },
      payload: { subject_code: "MATH" },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      retrieval_status: "NO_VERIFIED_QUESTION",
      assessment: null,
    });
  });

  it("validates filters before reading the student profile", async () => {
    const getByAuthUserId = vi.fn<StudentStore["getByAuthUserId"]>();
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(getByAuthUserId),
      createAssessmentStore(),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/practice",
      headers: { authorization: "Bearer valid-token" },
      payload: { subject_code: "LITERATURE" },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).error).toBe("INVALID_REQUEST");
    expect(getByAuthUserId).not.toHaveBeenCalled();
  });

  it("requires a student profile", async () => {
    const createPractice = vi.fn<AssessmentStore["createPractice"]>();
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => null)),
      createAssessmentStore({ createPractice }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/practice",
      headers: { authorization: "Bearer valid-token" },
      payload: { subject_code: "MATH" },
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "PROFILE_NOT_FOUND" });
    expect(createPractice).not.toHaveBeenCalled();
  });

  it("caps HIGH wellness practice to foundation questions at difficulty 3", async () => {
    const createPractice = vi.fn(async () => practice);
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({ createPractice }),
      createWellnessStore("HIGH"),
      authVerifier,
    );
    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/practice",
      headers: { authorization: "Bearer valid-token" },
      payload: { subject_code: "MATH", difficulty_min: 4, difficulty_max: 5 },
    });
    await app.close();
    expect(response.statusCode).toBe(201);
    expect(createPractice).toHaveBeenCalledWith(
      "firebase-user-123",
      expect.objectContaining({ difficulty_min: 3, difficulty_max: 3 }),
      "FOUNDATION_ONLY",
    );
  });

  it("withholds every practice question for URGENT wellness", async () => {
    const createPractice = vi.fn(async () => practice);
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({ createPractice }),
      createWellnessStore("URGENT"),
      authVerifier,
    );
    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/practice",
      headers: { authorization: "Bearer valid-token" },
      payload: { subject_code: "MATH" },
    });
    await app.close();
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      retrieval_status: "WITHHELD_FOR_SAFETY",
      assessment: null,
    });
    expect(createPractice).not.toHaveBeenCalled();
  });
});

describe("POST /v1/assessments/:assessment_id/submissions", () => {
  const payload = {
    submission_id: "123e4567-e89b-12d3-a456-426614174000",
    responses: [
      {
        assessment_item_id: "itm_123e4567-e89b-12d3-a456-426614174000",
        response: { kind: "MCQ_SINGLE", selected_option_index: 1 },
        confidence: 4,
      },
    ],
  } as const;

  it("returns rule-first grading and reveals the solution after submit", async () => {
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore(),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/asm_123e4567-e89b-12d3-a456-426614174000/submissions",
      headers: { authorization: "Bearer valid-token" },
      payload,
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    const parsed = SubmitAssessmentResponseSchema.parse(response.json());
    expect(parsed.replayed).toBe(false);
    expect(parsed.result.attempts[0]?.solution.kind).toBe("MCQ_SINGLE");
  });

  it("returns the stored result for an idempotent replay", async () => {
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({
        submit: vi.fn<AssessmentStore["submit"]>(async () => ({
          kind: "replayed",
          result: submissionResult,
        })),
      }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/asm_123e4567-e89b-12d3-a456-426614174000/submissions",
      headers: { authorization: "Bearer valid-token" },
      payload,
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(SubmitAssessmentResponseSchema.parse(response.json()).replayed).toBe(true);
  });

  it.each([
    ["not_found", 404, "ASSESSMENT_NOT_FOUND"],
    ["conflict", 409, "ASSESSMENT_ALREADY_SUBMITTED"],
  ] as const)("maps %s store outcomes to HTTP %i", async (kind, status, error) => {
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({
        submit: vi.fn<AssessmentStore["submit"]>(async () => ({ kind })),
      }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/asm_123e4567-e89b-12d3-a456-426614174000/submissions",
      headers: { authorization: "Bearer valid-token" },
      payload,
    });
    await app.close();

    expect(response.statusCode).toBe(status);
    expect(response.json()).toMatchObject({ error });
  });

  it("returns a validation error for a response set that does not match the assessment", async () => {
    const app = await buildApp();
    await registerAssessmentRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createAssessmentStore({
        submit: vi.fn<AssessmentStore["submit"]>(async () => ({
          kind: "invalid",
          message: "Phải gửi đúng một câu trả lời cho mọi câu trong bài đánh giá.",
        })),
      }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/assessments/asm_123e4567-e89b-12d3-a456-426614174000/submissions",
      headers: { authorization: "Bearer valid-token" },
      payload,
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).issues[0]?.path).toBe("responses");
  });
});
