import { describe, expect, it } from "vitest";

import { CreateWellnessCheckInRequestSchema, WellnessCheckInResponseSchema } from "./wellness.js";

const request = {
  request_id: "123e4567-e89b-12d3-a456-426614174000",
  date: "2026-08-07",
  mood_1_5: 3,
  stress_1_5: 4,
  energy_1_5: 2,
  sleep_hours: 5.5,
  physical_symptoms_affect_learning: false,
  missed_sessions_last_3d: 0,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 390,
  immediate_safety_concern: "NONE",
  consent: { accepted: true, version: "wellness-consent-v1" },
} as const;

describe("wellness contracts", () => {
  it("accepts a structured check-in and evaluated response", () => {
    expect(CreateWellnessCheckInRequestSchema.parse(request).sleep_hours).toBe(5.5);
    expect(
      WellnessCheckInResponseSchema.parse({
        check_in: {
          check_in_id: "wci_123e4567-e89b-12d3-a456-426614174000",
          student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
          request_id: request.request_id,
          date: request.date,
          mood_1_5: request.mood_1_5,
          stress_1_5: request.stress_1_5,
          energy_1_5: request.energy_1_5,
          sleep_hours: request.sleep_hours,
          physical_symptoms_affect_learning: request.physical_symptoms_affect_learning,
          missed_sessions_last_3d: request.missed_sessions_last_3d,
          planned_load_minutes_last_3d: request.planned_load_minutes_last_3d,
          actual_load_minutes_last_3d: request.actual_load_minutes_last_3d,
          immediate_safety_concern: request.immediate_safety_concern,
          consent_version: "wellness-consent-v1",
          policy: {
            risk_level: "HIGH",
            plan_status: "RECOVERY",
            load_cap_percent: 50,
            practice_access: "FOUNDATION_ONLY",
            escalation_required: false,
            reason_codes: ["SLEEP_UNDER_6_HOURS", "STRESS_HIGH_ENERGY_LOW"],
            guidance_message: "Hôm nay nên giảm tải và ưu tiên phục hồi.",
            recommended_actions: ["Giảm một nửa tải học trong ngày."],
            follow_up_questions: ["Em có thể check-in lại sau khi nghỉ không?"],
            policy_version: "wellness-rules-v1",
            evaluated_at: "2026-08-06T10:00:00.000Z",
          },
          created_at: "2026-08-06T10:00:00.000Z",
          expires_at: "2026-08-20T10:00:00.000Z",
        },
        replayed: false,
      }).check_in.policy.risk_level,
    ).toBe("HIGH");
  });

  it("requires explicit consent and rejects free-text fields", () => {
    expect(
      CreateWellnessCheckInRequestSchema.safeParse({
        ...request,
        consent: { accepted: false, version: "wellness-consent-v1" },
      }).success,
    ).toBe(false);
    expect(
      CreateWellnessCheckInRequestSchema.safeParse({
        ...request,
        free_text_checkin: "Nhật ký tự do không nằm trong MVP.",
      }).success,
    ).toBe(false);
  });
});
