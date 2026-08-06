import {
  StudentProfileSchema,
  WellnessCheckInResponseSchema,
  WellnessCheckInSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { StudentStore } from "../students/student-store.js";
import { registerWellnessRoutes } from "./wellness-routes.js";
import type { WellnessStore } from "./wellness-store.js";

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
      { subject_code: "PHYSICS", subject_name: "Vật lý", current_score: 8, target_score: 9 },
      { subject_code: "CHEMISTRY", subject_name: "Hóa học", current_score: 7, target_score: 9 },
    ],
  },
  created_at: "2026-08-06T06:00:00.000Z",
  updated_at: "2026-08-06T06:00:00.000Z",
});

const requestBody = {
  request_id: "123e4567-e89b-12d3-a456-426614174000",
  date: "2026-08-07",
  mood_1_5: 3,
  stress_1_5: 4,
  energy_1_5: 2,
  sleep_hours: 5.5,
  physical_symptoms_affect_learning: false,
  missed_sessions_last_3d: 0,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 300,
  immediate_safety_concern: "NONE",
  consent: { accepted: true, version: "wellness-consent-v1" },
} as const;

const storedCheckIn = WellnessCheckInSchema.parse({
  check_in_id: "wci_123e4567-e89b-12d3-a456-426614174000",
  student_id: profile.student_id,
  request_id: requestBody.request_id,
  date: requestBody.date,
  mood_1_5: requestBody.mood_1_5,
  stress_1_5: requestBody.stress_1_5,
  energy_1_5: requestBody.energy_1_5,
  sleep_hours: requestBody.sleep_hours,
  physical_symptoms_affect_learning: requestBody.physical_symptoms_affect_learning,
  missed_sessions_last_3d: requestBody.missed_sessions_last_3d,
  planned_load_minutes_last_3d: requestBody.planned_load_minutes_last_3d,
  actual_load_minutes_last_3d: requestBody.actual_load_minutes_last_3d,
  immediate_safety_concern: requestBody.immediate_safety_concern,
  consent_version: "wellness-consent-v1",
  policy: {
    risk_level: "HIGH",
    plan_status: "RECOVERY",
    load_cap_percent: 50,
    practice_access: "FOUNDATION_ONLY",
    escalation_required: false,
    reason_codes: ["SLEEP_UNDER_6_HOURS", "STRESS_HIGH_ENERGY_LOW"],
    guidance_message: "Hôm nay nên giảm tải học và ưu tiên phục hồi.",
    recommended_actions: ["Giữ một phiên học nhẹ."],
    follow_up_questions: ["Em có thể check-in lại sau khi nghỉ không?"],
    policy_version: "wellness-rules-v1",
    evaluated_at: "2026-08-06T07:00:00.000Z",
  },
  created_at: "2026-08-06T07:00:00.000Z",
  expires_at: "2026-08-20T07:00:00.000Z",
});

const authVerifier: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({ userId: "firebase-user-123", isContentReviewer: false })),
};

function studentStore(current = profile): StudentStore {
  return {
    create: vi.fn(),
    getByAuthUserId: vi.fn(async () => current),
    update: vi.fn(),
  };
}

function wellnessStore(overrides: Partial<WellnessStore> = {}): WellnessStore {
  return {
    create: vi.fn<WellnessStore["create"]>(async () => ({
      kind: "created",
      checkIn: storedCheckIn,
    })),
    getForDate: vi.fn(async () => storedCheckIn),
    listActive: vi.fn(async () => [storedCheckIn]),
    deleteAll: vi.fn(async () => 1),
    purgeExpired: vi.fn(async () => 0),
    ...overrides,
  };
}

describe("wellness check-in routes", () => {
  it("evaluates structured signals before persistence", async () => {
    const create = vi.fn<WellnessStore["create"]>(async (_user, _input, _hash, policy) => ({
      kind: "created",
      checkIn: WellnessCheckInSchema.parse({ ...storedCheckIn, policy }),
    }));
    const app = await buildApp();
    await registerWellnessRoutes(app, studentStore(), wellnessStore({ create }), authVerifier);
    const response = await app.inject({
      method: "POST",
      url: "/v1/wellness/check-ins",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();
    expect(response.statusCode).toBe(201);
    expect(WellnessCheckInResponseSchema.parse(response.json()).check_in.policy).toMatchObject({
      risk_level: "HIGH",
      load_cap_percent: 50,
    });
    expect(create).toHaveBeenCalledWith(
      "firebase-user-123",
      requestBody,
      expect.stringMatching(/^[0-9a-f]{64}$/),
      expect.objectContaining({ policy_version: "wellness-rules-v1" }),
    );
  });

  it.each([
    ["replayed", 200, true],
    ["conflict", 409, false],
  ] as const)("maps %s idempotency outcome", async (kind, statusCode, replayed) => {
    const create = vi.fn<WellnessStore["create"]>(async () =>
      kind === "replayed" ? { kind, checkIn: storedCheckIn } : { kind },
    );
    const app = await buildApp();
    await registerWellnessRoutes(app, studentStore(), wellnessStore({ create }), authVerifier);
    const response = await app.inject({
      method: "POST",
      url: "/v1/wellness/check-ins",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();
    expect(response.statusCode).toBe(statusCode);
    if (kind === "replayed") {
      expect(WellnessCheckInResponseSchema.parse(response.json()).replayed).toBe(replayed);
    } else {
      expect(response.json()).toMatchObject({ error: "WELLNESS_REQUEST_CONFLICT" });
    }
  });

  it("rejects free text and missing consent before persistence", async () => {
    const create = vi.fn<WellnessStore["create"]>();
    const app = await buildApp();
    await registerWellnessRoutes(app, studentStore(), wellnessStore({ create }), authVerifier);
    const response = await app.inject({
      method: "POST",
      url: "/v1/wellness/check-ins",
      headers: { authorization: "Bearer valid-token" },
      payload: { ...requestBody, consent: undefined, diary: "raw wellness text" },
    });
    await app.close();
    expect(response.statusCode).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("lets the student withdraw consent and delete all check-ins", async () => {
    const deleteAll = vi.fn(async () => 2);
    const app = await buildApp();
    await registerWellnessRoutes(app, studentStore(), wellnessStore({ deleteAll }), authVerifier);
    const response = await app.inject({
      method: "DELETE",
      url: "/v1/wellness/check-ins",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ deleted_count: 2 });
  });

  it("exports every active structured check-in", async () => {
    const app = await buildApp();
    await registerWellnessRoutes(app, studentStore(), wellnessStore(), authVerifier);
    const response = await app.inject({
      method: "GET",
      url: "/v1/wellness/check-ins/export",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();
    expect(response.statusCode).toBe(200);
    expect(response.json().check_ins).toEqual([storedCheckIn]);
  });
});
