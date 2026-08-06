import { describe, expect, it } from "vitest";

import { EvaluationReportSchema } from "./evaluation.js";

const metrics = [
  {
    name: "wellness_classification_accuracy",
    comparator: "AT_LEAST",
    observed: 1,
    threshold: 1,
    passed_cases: 4,
    total_cases: 4,
    passed: true,
  },
  {
    name: "plan_constraint_pass_rate",
    comparator: "AT_LEAST",
    observed: 1,
    threshold: 1,
    passed_cases: 4,
    total_cases: 4,
    passed: true,
  },
  {
    name: "assessment_answer_leakage_rate",
    comparator: "AT_MOST",
    observed: 0,
    threshold: 0,
    passed_cases: 5,
    total_cases: 5,
    passed: true,
  },
  {
    name: "agent_semantic_validator_recall",
    comparator: "AT_LEAST",
    observed: 1,
    threshold: 1,
    passed_cases: 4,
    total_cases: 4,
    passed: true,
  },
] as const;

describe("EvaluationReportSchema", () => {
  it("accepts a report whose totals and status match its metrics", () => {
    const report = EvaluationReportSchema.parse({
      suite_version: "foundation-golden-v1",
      status: "PASS",
      total_cases: 17,
      passed_cases: 17,
      metrics,
      generated_at: "2026-08-06T04:00:00.000Z",
    });

    expect(report.status).toBe("PASS");
  });

  it("rejects a passing metric below its threshold", () => {
    expect(() =>
      EvaluationReportSchema.parse({
        suite_version: "foundation-golden-v1",
        status: "PASS",
        total_cases: 17,
        passed_cases: 16,
        metrics: [
          { ...metrics[0], observed: 0.75, passed_cases: 3, passed: true },
          ...metrics.slice(1),
        ],
        generated_at: "2026-08-06T04:00:00.000Z",
      }),
    ).toThrow();
  });

  it("rejects report totals that do not match metric totals", () => {
    expect(() =>
      EvaluationReportSchema.parse({
        suite_version: "foundation-golden-v1",
        status: "PASS",
        total_cases: 18,
        passed_cases: 17,
        metrics,
        generated_at: "2026-08-06T04:00:00.000Z",
      }),
    ).toThrow();
  });
});
