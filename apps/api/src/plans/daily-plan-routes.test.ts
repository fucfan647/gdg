import {
  DailyPlanResponseSchema,
  DailyPlanSchema,
  StudentProfileSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "../students/student-store.js";
import type { WellnessStore } from "../wellness/wellness-store.js";
import { registerDailyPlanRoutes } from "./daily-plan-routes.js";
import type { DailyPlanStore } from "./daily-plan-store.js";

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

const plan = DailyPlanSchema.parse({
  plan_id: "pln_123e4567-e89b-12d3-a456-426614174000",
  student_id: profile.student_id,
  date: "2026-08-07",
  timezone: profile.timezone,
  version: 1,
  plan_status: "NORMAL",
  total_study_minutes: 100,
  load_change_percent: 0,
  assumptions: ["Dùng khung giờ rảnh lặp lại từ hồ sơ."],
  blocks: [
    {
      block_id: "blk_123e4567-e89b-12d3-a456-426614174000",
      start_time: "19:00",
      end_time: "19:50",
      subject_code: "MATH",
      subject: "Toán",
      topic: "Củng cố khoảng cách điểm hiện tại và mục tiêu",
      activity: "Active recall phần kiến thức cần củng cố của Toán",
      method: "ACTIVE_RECALL",
      expected_outcome: "Hoàn thành 10 lượt active recall và đạt ít nhất 80% tự kiểm tra.",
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
      activity: "Ôn nhẹ và ghi lỗi trọng tâm của Hóa học",
      method: "LIGHT_REVIEW",
      expected_outcome: "Ghi lại ít nhất 3 lỗi hoặc điểm chưa chắc để kiểm tra lại.",
      intensity: "LOW",
      break_after_minutes: 0,
      study_minutes: 50,
    },
  ],
  algorithm_version: "deterministic-gap-v1",
  source_profile_updated_at: profile.updated_at,
  created_at: "2026-08-06T07:00:00.000Z",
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

function createDailyPlanStore(overrides: Partial<DailyPlanStore> = {}): DailyPlanStore {
  return {
    createCurrent: vi.fn(async () => plan),
    getCurrent: vi.fn(async () => plan),
    ...overrides,
  };
}

function createWellnessStore(): WellnessStore {
  return {
    create: vi.fn(),
    getForDate: vi.fn(async () => null),
    listActive: vi.fn(),
    deleteAll: vi.fn(),
    purgeExpired: vi.fn(),
  };
}

describe("POST /v1/plans/daily", () => {
  it("creates a deterministic current plan for the authenticated student", async () => {
    const createCurrent = vi.fn(async () => plan);
    const app = await buildApp();
    await registerDailyPlanRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createDailyPlanStore({ createCurrent }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/plans/daily",
      headers: { authorization: "Bearer valid-token" },
      payload: { date: "2026-08-07", available_minutes: 150 },
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(DailyPlanResponseSchema.parse(response.json()).plan.plan_id).toBe(plan.plan_id);
    expect(createCurrent).toHaveBeenCalledWith(
      "firebase-user-123",
      expect.objectContaining({
        date: "2026-08-07",
        algorithm_version: "deterministic-wellness-v2",
      }),
    );
  });

  it("rejects an invalid planning request before reading the profile", async () => {
    const getByAuthUserId = vi.fn<StudentStore["getByAuthUserId"]>();
    const app = await buildApp();
    await registerDailyPlanRoutes(
      app,
      createStudentStore(getByAuthUserId),
      createDailyPlanStore(),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/plans/daily",
      headers: { authorization: "Bearer valid-token" },
      payload: { date: "07/08/2026" },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).error).toBe("INVALID_REQUEST");
    expect(getByAuthUserId).not.toHaveBeenCalled();
  });

  it("requires a student profile before planning", async () => {
    const createCurrent = vi.fn<DailyPlanStore["createCurrent"]>();
    const app = await buildApp();
    await registerDailyPlanRoutes(
      app,
      createStudentStore(vi.fn(async () => null)),
      createDailyPlanStore({ createCurrent }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/plans/daily",
      headers: { authorization: "Bearer valid-token" },
      payload: { date: "2026-08-07" },
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "PROFILE_NOT_FOUND" });
    expect(createCurrent).not.toHaveBeenCalled();
  });
});

describe("GET /v1/plans/daily", () => {
  it("returns the current version for the authenticated student and date", async () => {
    const getCurrent = vi.fn(async () => plan);
    const app = await buildApp();
    await registerDailyPlanRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createDailyPlanStore({ getCurrent }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "GET",
      url: "/v1/plans/daily?date=2026-08-07",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(DailyPlanResponseSchema.parse(response.json()).plan.version).toBe(1);
    expect(getCurrent).toHaveBeenCalledWith("firebase-user-123", "2026-08-07");
  });

  it("returns not found when the selected date has no current plan", async () => {
    const app = await buildApp();
    await registerDailyPlanRoutes(
      app,
      createStudentStore(vi.fn(async () => profile)),
      createDailyPlanStore({ getCurrent: vi.fn(async () => null) }),
      createWellnessStore(),
      authVerifier,
    );

    const response = await app.inject({
      method: "GET",
      url: "/v1/plans/daily?date=2026-08-07",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "PLAN_NOT_FOUND" });
  });
});
