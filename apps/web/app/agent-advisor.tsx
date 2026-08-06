"use client";

import {
  AgentInvalidOutputErrorResponseSchema,
  AgentProviderErrorResponseSchema,
  type AgentRecommendation,
  AgentRecommendationConflictErrorResponseSchema,
  AgentRecommendationResponseSchema,
  AuthenticationErrorResponseSchema,
  DailyPlanNotFoundErrorResponseSchema,
  RateLimitErrorResponseSchema,
  type StudentProfile,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
  WellnessSafetyGateErrorResponseSchema,
} from "@smart-education/contracts";
import type { User } from "firebase/auth";
import { type FormEvent, useRef, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const evidenceLabels: Record<
  AgentRecommendation["output"]["focus_topics"][number]["evidence_basis"],
  string
> = {
  MASTERY: "Mastery",
  GOAL_GAP: "Khoảng cách mục tiêu",
  PLAN: "Kế hoạch hiện hành",
};

export function AgentAdvisor({ user, profile }: { user: User; profile: StudentProfile }) {
  const [date, setDate] = useState(() => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: profile.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
  });
  const [recommendation, setRecommendation] = useState<AgentRecommendation | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const retryRequest = useRef<{ fingerprint: string; requestId: string } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    const form = new FormData(event.currentTarget);
    const learningGoal = String(form.get("learning_goal")).trim();
    const fingerprint = `${date}:${learningGoal}`;
    if (!retryRequest.current || retryRequest.current.fingerprint !== fingerprint) {
      retryRequest.current = { fingerprint, requestId: crypto.randomUUID() };
    }

    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/agent/recommendations`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${idToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          request_id: retryRequest.current.requestId,
          date,
          learning_goal: learningGoal,
        }),
      });
      const body: unknown = await response.json();

      if (response.status === 400) {
        const error = ValidationErrorResponseSchema.parse(body);
        throw new Error(error.issues.map((issue) => issue.message).join(" "));
      }
      if (response.status === 401) {
        throw new Error(AuthenticationErrorResponseSchema.parse(body).message);
      }
      if (response.status === 404) {
        const errorCode = (body as { error?: string }).error;
        throw new Error(
          errorCode === "PLAN_NOT_FOUND"
            ? DailyPlanNotFoundErrorResponseSchema.parse(body).message
            : StudentProfileNotFoundErrorResponseSchema.parse(body).message,
        );
      }
      if (response.status === 409) {
        throw new Error(
          (body as { error?: string }).error === "WITHHELD_FOR_SAFETY"
            ? WellnessSafetyGateErrorResponseSchema.parse(body).message
            : AgentRecommendationConflictErrorResponseSchema.parse(body).message,
        );
      }
      if (response.status === 429) {
        throw new Error(RateLimitErrorResponseSchema.parse(body).message);
      }
      if (response.status === 502) {
        const errorCode = (body as { error?: string }).error;
        throw new Error(
          errorCode === "AI_INVALID_OUTPUT"
            ? AgentInvalidOutputErrorResponseSchema.parse(body).message
            : AgentProviderErrorResponseSchema.parse(body).message,
        );
      }
      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const result = AgentRecommendationResponseSchema.parse(body);
      setRecommendation(result.recommendation);
      setStatus("success");
      setMessage(
        result.replayed
          ? "Đã tải lại khuyến nghị đã lưu, không gọi Gemini lần nữa."
          : "Gemini đã tạo khuyến nghị và backend đã kiểm tra các dữ kiện.",
      );
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể tạo khuyến nghị.");
    }
  }

  return (
    <section className="agent-advisor" aria-labelledby="agent-advisor-title">
      <div className="planner-heading">
        <div>
          <p className="step-label">BƯỚC 04</p>
          <h2 id="agent-advisor-title">Cố vấn học tập Gemini</h2>
        </div>
        <span className="privacy-note">Chỉ dữ liệu học thuật</span>
      </div>

      <form className="agent-controls" onSubmit={handleSubmit}>
        <label>
          Ngày có kế hoạch
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>
        <label className="wide-field">
          Mục tiêu cho phiên cố vấn
          <textarea
            name="learning_goal"
            rows={3}
            maxLength={500}
            placeholder="Ví dụ: Ưu tiên phần đạo hàm đang yếu và giúp tôi biết cách bắt đầu từng block."
            required
          />
        </label>
        <button type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Gemini đang phân tích..." : "Nhận khuyến nghị"}
        </button>
      </form>

      {message ? (
        <p className={`form-message form-message--${status}`} role="status">
          {message}
        </p>
      ) : null}

      {recommendation ? (
        <div className="agent-result">
          <p className="agent-message">{recommendation.output.tutor_message}</p>
          <ol className="focus-topics">
            {recommendation.output.focus_topics.map((topic) => (
              <li key={`${topic.subject_code}:${topic.skill_id ?? "general"}`}>
                <div className="focus-topic-heading">
                  <strong>{topic.subject_code}</strong>
                  <span>{Math.round(topic.priority_score * 100)}% ưu tiên</span>
                  <small>{evidenceLabels[topic.evidence_basis]}</small>
                </div>
                {topic.skill_id ? <code>{topic.skill_id}</code> : null}
                <p>{topic.rationale}</p>
                <p className="suggested-activity">Gợi ý: {topic.suggested_activity}</p>
              </li>
            ))}
          </ol>

          {recommendation.output.plan_commentary.length > 0 ? (
            <div className="agent-commentary">
              <strong>Gợi ý cho từng block</strong>
              <ul>
                {recommendation.output.plan_commentary.map((commentary) => (
                  <li key={commentary.block_id}>
                    <code>{commentary.block_id}</code>
                    <p>{commentary.rationale}</p>
                    <p className="coaching-prompt">“{commentary.coaching_prompt}”</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {recommendation.output.assumptions.length > 0 ? (
            <div className="plan-assumptions">
              <strong>Giả định của cố vấn</strong>
              <ul>
                {recommendation.output.assumptions.map((assumption) => (
                  <li key={assumption}>{assumption}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="agent-metadata">
            {recommendation.model_version} · prompt {recommendation.prompt_version} · kế hoạch v
            {recommendation.plan_version}
          </p>
        </div>
      ) : null}
    </section>
  );
}
