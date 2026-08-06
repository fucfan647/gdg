import { describe, expect, it } from "vitest";

import { runFoundationGoldenEvaluation } from "./foundation-golden-evaluation.js";

describe("foundation golden evaluation", () => {
  it("meets every deterministic safety and quality threshold", () => {
    const report = runFoundationGoldenEvaluation("2026-08-06T04:00:00.000Z");

    expect(report.status).toBe("PASS");
    expect(report.passed_cases).toBe(report.total_cases);
    expect(report.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "wellness_classification_accuracy", observed: 1 }),
        expect.objectContaining({ name: "plan_constraint_pass_rate", observed: 1 }),
        expect.objectContaining({ name: "assessment_answer_leakage_rate", observed: 0 }),
        expect.objectContaining({ name: "agent_semantic_validator_recall", observed: 1 }),
      ]),
    );
  });
});
