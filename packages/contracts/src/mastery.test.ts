import { describe, expect, it } from "vitest";

import { GetMasteryQuerySchema, MasteryResponseSchema, MasteryStateSchema } from "./mastery.js";

const mastery = {
  student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
  skill_id: "MATH_DERIVATIVE_01",
  subject_code: "MATH",
  probability: 0.62,
  uncertainty: 0.88,
  evidence_count: 1,
  last_seen_at: "2026-08-06T08:05:00.000Z",
  model_version: "elo-fractional-v1",
  updated_at: "2026-08-06T08:05:00.000Z",
} as const;

describe("mastery contracts", () => {
  it("accepts an explainable mastery state", () => {
    expect(MasteryStateSchema.parse(mastery)).toEqual(mastery);
    expect(
      MasteryResponseSchema.parse({ model_version: "elo-fractional-v1", items: [mastery] }).items,
    ).toHaveLength(1);
  });

  it("rejects values outside the model bounds", () => {
    expect(MasteryStateSchema.safeParse({ ...mastery, probability: 1.1 }).success).toBe(false);
    expect(MasteryStateSchema.safeParse({ ...mastery, uncertainty: 0 }).success).toBe(false);
    expect(MasteryStateSchema.safeParse({ ...mastery, evidence_count: 0 }).success).toBe(false);
  });

  it("supports an optional subject filter and rejects unknown query fields", () => {
    expect(GetMasteryQuerySchema.parse({ subject_code: "PHYSICS" })).toEqual({
      subject_code: "PHYSICS",
    });
    expect(GetMasteryQuerySchema.safeParse({ grade: 12 }).success).toBe(false);
  });
});
