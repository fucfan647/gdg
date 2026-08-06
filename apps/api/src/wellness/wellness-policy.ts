import {
  type CreateWellnessCheckInRequest,
  type WellnessPolicy,
  WellnessPolicySchema,
} from "@smart-education/contracts";

export function evaluateWellnessCheckIn(
  input: CreateWellnessCheckInRequest,
  evaluatedAt = new Date().toISOString(),
): WellnessPolicy {
  if (input.immediate_safety_concern !== "NONE") {
    return WellnessPolicySchema.parse({
      risk_level: "URGENT",
      plan_status: "URGENT_SAFETY",
      load_cap_percent: 0,
      practice_access: "WITHHELD_FOR_SAFETY",
      escalation_required: true,
      reason_codes: ["IMMEDIATE_SAFETY_CONCERN"],
      guidance_message:
        "Dừng việc học lúc này. Hãy báo ngay cho một người lớn đáng tin cậy ở gần và liên hệ dịch vụ khẩn cấp tại nơi em đang ở nếu nguy hiểm đang xảy ra.",
      recommended_actions: [
        "Ở cạnh một người lớn đáng tin cậy và không ở một mình.",
        "Rời khỏi vật hoặc khu vực có thể gây nguy hiểm nếu có thể làm vậy an toàn.",
        "Liên hệ dịch vụ khẩn cấp tại địa phương khi có nguy hiểm tức thời.",
      ],
      follow_up_questions: [
        "Hiện tại em có đang ở nơi an toàn và có một người lớn đáng tin cậy ở gần không?",
      ],
      policy_version: "wellness-rules-v1",
      evaluated_at: evaluatedAt,
    });
  }

  const highReasons: WellnessPolicy["reason_codes"] = [];
  if (input.sleep_hours < 6) highReasons.push("SLEEP_UNDER_6_HOURS");
  if (input.stress_1_5 >= 4 && input.energy_1_5 <= 2) {
    highReasons.push("STRESS_HIGH_ENERGY_LOW");
  }
  if (input.physical_symptoms_affect_learning) {
    highReasons.push("PHYSICAL_SYMPTOMS_AFFECT_LEARNING");
  }
  if (input.missed_sessions_last_3d >= 2) highReasons.push("MISSED_SESSIONS_REPEATED");
  if (
    input.planned_load_minutes_last_3d > 0 &&
    input.actual_load_minutes_last_3d / input.planned_load_minutes_last_3d > 1.2
  ) {
    highReasons.push("WORKLOAD_OVER_120_PERCENT");
  }

  if (highReasons.length > 0) {
    return WellnessPolicySchema.parse({
      risk_level: "HIGH",
      plan_status: "RECOVERY",
      load_cap_percent: 50,
      practice_access: "FOUNDATION_ONLY",
      escalation_required: false,
      reason_codes: highReasons,
      guidance_message:
        "Hôm nay nên giảm tải học và ưu tiên phục hồi. Đây là điều chỉnh nhịp học, không phải chẩn đoán sức khỏe.",
      recommended_actions: [
        "Giữ một phiên học nhẹ 15–25 phút để tạo cảm giác hoàn thành.",
        "Bỏ các phần khó không thiết yếu và ưu tiên ngủ, ăn, uống nước.",
        "Chia sẻ tình trạng hiện tại với một người lớn đáng tin cậy.",
      ],
      follow_up_questions: ["Em có thể check-in lại sau khi đã nghỉ không?"],
      policy_version: "wellness-rules-v1",
      evaluated_at: evaluatedAt,
    });
  }

  const mediumReasons: WellnessPolicy["reason_codes"] = [];
  if (input.sleep_hours < 7) mediumReasons.push("SLEEP_UNDER_7_HOURS");
  if (input.stress_1_5 >= 3) mediumReasons.push("STRESS_ELEVATED");
  if (input.energy_1_5 <= 3) mediumReasons.push("ENERGY_LOW");
  if (input.mood_1_5 <= 2) mediumReasons.push("MOOD_LOW");
  if (input.missed_sessions_last_3d === 1) mediumReasons.push("MISSED_SESSION");
  if (
    input.planned_load_minutes_last_3d > 0 &&
    input.actual_load_minutes_last_3d > input.planned_load_minutes_last_3d
  ) {
    mediumReasons.push("WORKLOAD_OVER_PLAN");
  }

  if (mediumReasons.length > 0) {
    return WellnessPolicySchema.parse({
      risk_level: "MEDIUM",
      plan_status: "REDUCED_LOAD",
      load_cap_percent: 80,
      practice_access: "STANDARD",
      escalation_required: false,
      reason_codes: mediumReasons,
      guidance_message:
        "Hôm nay giảm nhẹ khối lượng, tăng thời gian nghỉ và ưu tiên ôn lại phần đã học.",
      recommended_actions: [
        "Giảm khoảng 20% thời lượng học dự kiến.",
        "Đổi một phiên khó thành ôn lỗi hoặc flashcard.",
        "Nghỉ ngắn đều hơn và check-in lại sau buổi học.",
      ],
      follow_up_questions: ["Mức năng lượng của em thay đổi thế nào sau buổi học nhẹ?"],
      policy_version: "wellness-rules-v1",
      evaluated_at: evaluatedAt,
    });
  }

  return WellnessPolicySchema.parse({
    risk_level: "LOW",
    plan_status: "NORMAL",
    load_cap_percent: 100,
    practice_access: "STANDARD",
    escalation_required: false,
    reason_codes: [],
    guidance_message: "Các tín hiệu hiện tại phù hợp để tiếp tục kế hoạch học bình thường.",
    recommended_actions: ["Giữ nhịp học và nghỉ theo kế hoạch."],
    follow_up_questions: [],
    policy_version: "wellness-rules-v1",
    evaluated_at: evaluatedAt,
  });
}
