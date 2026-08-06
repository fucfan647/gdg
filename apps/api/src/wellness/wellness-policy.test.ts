import { CreateWellnessCheckInRequestSchema } from "@smart-education/contracts";
import { describe, expect, it } from "vitest";

import { evaluateWellnessCheckIn } from "./wellness-policy.js";

const baseline = CreateWellnessCheckInRequestSchema.parse({
  request_id: "123e4567-e89b-12d3-a456-426614174000",
  date: "2026-08-07",
  mood_1_5: 4,
  stress_1_5: 2,
  energy_1_5: 4,
  sleep_hours: 8,
  physical_symptoms_affect_learning: false,
  missed_sessions_last_3d: 0,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 300,
  immediate_safety_concern: "NONE",
  consent: { accepted: true, version: "wellness-consent-v1" },
});

describe("evaluateWellnessCheckIn", () => {
  it.each([
    [{ sleep_hours: 5.75 }, "SLEEP_UNDER_6_HOURS"],
    [{ stress_1_5: 4, energy_1_5: 2 }, "STRESS_HIGH_ENERGY_LOW"],
    [{ physical_symptoms_affect_learning: true }, "PHYSICAL_SYMPTOMS_AFFECT_LEARNING"],
    [{ missed_sessions_last_3d: 2 }, "MISSED_SESSIONS_REPEATED"],
    [{ actual_load_minutes_last_3d: 361 }, "WORKLOAD_OVER_120_PERCENT"],
  ] as const)("maps the blueprint HIGH rule %j", (override, reason) => {
    const policy = evaluateWellnessCheckIn({ ...baseline, ...override });
    expect(policy.risk_level).toBe("HIGH");
    expect(policy.reason_codes).toContain(reason);
    expect(policy.load_cap_percent).toBe(50);
  });

  it("does not treat exactly 120 percent workload as HIGH", () => {
    expect(
      evaluateWellnessCheckIn({ ...baseline, actual_load_minutes_last_3d: 360 }).risk_level,
    ).toBe("MEDIUM");
  });

  it("applies the project MEDIUM thresholds", () => {
    const policy = evaluateWellnessCheckIn({ ...baseline, sleep_hours: 6.5 });
    expect(policy).toMatchObject({
      risk_level: "MEDIUM",
      plan_status: "REDUCED_LOAD",
      load_cap_percent: 80,
    });
  });

  it("gives an explicit safety concern precedence over every learning rule", () => {
    const policy = evaluateWellnessCheckIn({
      ...baseline,
      sleep_hours: 3,
      immediate_safety_concern: "MEDICAL_EMERGENCY",
    });
    expect(policy).toMatchObject({
      risk_level: "URGENT",
      plan_status: "URGENT_SAFETY",
      practice_access: "WITHHELD_FOR_SAFETY",
      escalation_required: true,
    });
    expect(policy.follow_up_questions).toHaveLength(1);
  });
});
