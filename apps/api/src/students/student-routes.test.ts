import {
  CreateStudentResponseSchema,
  RateLimitErrorResponseSchema,
  StudentProfileSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import { registerStudentRoutes } from "./student-routes.js";
import type { StudentStore } from "./student-store.js";

const requestBody = {
  grade: 12,
  timezone: "Asia/Ho_Chi_Minh",
  available_time_windows: [{ start: "19:00", end: "22:00" }],
  target_sleep_window: { start: "23:00", end: "06:30" },
  admissions_goal: {
    exam_year: 2027,
    subject_goals: [
      {
        subject_code: "MATH",
        subject_name: "Toán",
        current_score: 7.4,
        target_score: 9,
      },
    ],
  },
} as const;

const authVerifier: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({ userId: "firebase-user-123" })),
};

describe("POST /v1/students", () => {
  it("creates a validated pseudonymous student profile", async () => {
    const create = vi.fn(async () =>
      StudentProfileSchema.parse({
        ...requestBody,
        student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
        admissions_goal: {
          ...requestBody.admissions_goal,
          target_total_score: 9,
        },
        created_at: "2026-08-06T06:00:00.000Z",
        updated_at: "2026-08-06T06:00:00.000Z",
      }),
    );
    const studentStore: StudentStore = { create };
    const app = buildApp();
    await registerStudentRoutes(app, studentStore, authVerifier);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(CreateStudentResponseSchema.parse(response.json()).student.student_id).toMatch(/^stu_/);
    expect(create).toHaveBeenCalledWith("firebase-user-123", requestBody);
  });

  it("rejects invalid input before writing to the database", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const app = buildApp();
    await registerStudentRoutes(app, { create }, authVerifier);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      headers: { authorization: "Bearer valid-token" },
      payload: { ...requestBody, grade: 11 },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).error).toBe("INVALID_REQUEST");
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects requests without a Firebase ID token", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const app = buildApp();
    await registerStudentRoutes(app, { create }, authVerifier);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: "UNAUTHENTICATED" });
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects an invalid Firebase ID token", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const rejectToken: AuthVerifier = {
      verifyIdToken: vi.fn(async () => {
        throw new Error("invalid token");
      }),
    };
    const app = buildApp();
    await registerStudentRoutes(app, { create }, rejectToken);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      headers: { authorization: "Bearer invalid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: "UNAUTHENTICATED" });
    expect(create).not.toHaveBeenCalled();
  });

  it("limits repeated onboarding requests from one IP", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const app = buildApp();
    await registerStudentRoutes(app, { create }, authVerifier);

    for (let requestNumber = 0; requestNumber < 5; requestNumber += 1) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/students",
        payload: requestBody,
      });
      expect(response.statusCode).toBe(401);
    }

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(429);
    expect(RateLimitErrorResponseSchema.parse(response.json()).error).toBe("RATE_LIMITED");
    expect(response.headers["retry-after"]).toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });
});
