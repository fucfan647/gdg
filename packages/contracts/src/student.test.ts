import { describe, expect, it } from "vitest";

import { CreateStudentRequestSchema } from "./student.js";

const validRequest = {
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

describe("CreateStudentRequestSchema", () => {
  it("accepts a pseudonymous grade 12 learning profile", () => {
    expect(CreateStudentRequestSchema.parse(validRequest)).toEqual(validRequest);
  });

  it("rejects overlapping availability windows", () => {
    const result = CreateStudentRequestSchema.safeParse({
      ...validRequest,
      available_time_windows: [
        { start: "19:00", end: "21:00" },
        { start: "20:30", end: "22:00" },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects a target score below the current score", () => {
    const result = CreateStudentRequestSchema.safeParse({
      ...validRequest,
      admissions_goal: {
        ...validRequest.admissions_goal,
        subject_goals: [
          {
            ...validRequest.admissions_goal.subject_goals[0],
            target_score: 7,
          },
        ],
      },
    });

    expect(result.success).toBe(false);
  });
});
