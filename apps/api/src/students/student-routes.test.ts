import {
  CreateStudentResponseSchema,
  StudentProfileSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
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
    registerStudentRoutes(app, studentStore);

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      payload: requestBody,
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(CreateStudentResponseSchema.parse(response.json()).student.student_id).toMatch(/^stu_/);
    expect(create).toHaveBeenCalledOnce();
  });

  it("rejects invalid input before writing to the database", async () => {
    const create = vi.fn<StudentStore["create"]>();
    const app = buildApp();
    registerStudentRoutes(app, { create });

    const response = await app.inject({
      method: "POST",
      url: "/v1/students",
      payload: { ...requestBody, grade: 11 },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).error).toBe("INVALID_REQUEST");
    expect(create).not.toHaveBeenCalled();
  });
});
