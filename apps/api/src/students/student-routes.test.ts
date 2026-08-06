import {
  RateLimitErrorResponseSchema,
  StudentProfileResponseSchema,
  StudentProfileSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import { registerStudentRoutes } from "./student-routes.js";
import { StudentAlreadyExistsError, type StudentStore } from "./student-store.js";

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
} as const;

const studentProfile = StudentProfileSchema.parse({
  ...requestBody,
  student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
  admissions_goal: {
    ...requestBody.admissions_goal,
    target_total_score: 27,
  },
  created_at: "2026-08-06T06:00:00.000Z",
  updated_at: "2026-08-06T06:00:00.000Z",
});

const authVerifier: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({
    userId: "firebase-user-123",
    isContentReviewer: false,
  })),
};

function createStudentStore(overrides: Partial<StudentStore> = {}): StudentStore {
  return {
    create: vi.fn(async () => studentProfile),
    getByAuthUserId: vi.fn(async () => studentProfile),
    update: vi.fn(async () => studentProfile),
    ...overrides,
  };
}

describe("POST /v1/students", () => {
  it("creates a validated pseudonymous student profile", async () => {
    const create = vi.fn(async () => studentProfile);
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ create }), authVerifier);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(StudentProfileResponseSchema.parse(response.json()).student.student_id).toMatch(/^stu_/);
    expect(create).toHaveBeenCalledWith("firebase-user-123", requestBody);
  });

  it("rejects invalid input before writing to the database", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ create }), authVerifier);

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
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ create }), authVerifier);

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
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ create }), rejectToken);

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

  it("returns a conflict when the authenticated user already has a profile", async () => {
    const create = vi.fn<StudentStore["create"]>(async () => {
      throw new StudentAlreadyExistsError();
    });
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ create }), authVerifier);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      headers: { authorization: "Bearer valid-token" },
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: "PROFILE_ALREADY_EXISTS" });
  });

  it("limits repeated onboarding requests from one IP", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ create }), authVerifier);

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

describe("GET /v1/students/me", () => {
  it("returns the profile owned by the authenticated user", async () => {
    const getByAuthUserId = vi.fn(async () => studentProfile);
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ getByAuthUserId }), authVerifier);

    const response = await app.inject({
      method: "GET",
      url: "/v1/students/me",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(StudentProfileResponseSchema.parse(response.json()).student).toEqual(studentProfile);
    expect(getByAuthUserId).toHaveBeenCalledWith("firebase-user-123");
  });

  it("returns not found when the authenticated user has no profile", async () => {
    const getByAuthUserId = vi.fn(async () => null);
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ getByAuthUserId }), authVerifier);

    const response = await app.inject({
      method: "GET",
      url: "/v1/students/me",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "PROFILE_NOT_FOUND" });
  });
});

describe("PATCH /v1/students/me", () => {
  it("updates the profile owned by the authenticated user", async () => {
    const update = vi.fn(async () => ({
      ...studentProfile,
      timezone: "Asia/Bangkok",
      updated_at: "2026-08-06T07:00:00.000Z",
    }));
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ update }), authVerifier);

    const response = await app.inject({
      method: "PATCH",
      url: "/v1/students/me",
      headers: { authorization: "Bearer valid-token" },
      payload: { timezone: "Asia/Bangkok" },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(StudentProfileResponseSchema.parse(response.json()).student.timezone).toBe(
      "Asia/Bangkok",
    );
    expect(update).toHaveBeenCalledWith("firebase-user-123", { timezone: "Asia/Bangkok" });
  });

  it("rejects an empty update before writing to the database", async () => {
    const update = vi.fn<StudentStore["update"]>();
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ update }), authVerifier);

    const response = await app.inject({
      method: "PATCH",
      url: "/v1/students/me",
      headers: { authorization: "Bearer valid-token" },
      payload: {},
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).error).toBe("INVALID_REQUEST");
    expect(update).not.toHaveBeenCalled();
  });

  it("returns not found when the authenticated user has no profile", async () => {
    const update = vi.fn(async () => null);
    const app = await buildApp();
    await registerStudentRoutes(app, createStudentStore({ update }), authVerifier);

    const response = await app.inject({
      method: "PATCH",
      url: "/v1/students/me",
      headers: { authorization: "Bearer valid-token" },
      payload: { timezone: "Asia/Bangkok" },
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "PROFILE_NOT_FOUND" });
  });
});
