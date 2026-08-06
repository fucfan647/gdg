"use client";

import {
  AuthenticationErrorResponseSchema,
  type DailyPlan,
  DailyPlanNotFoundErrorResponseSchema,
  DailyPlanResponseSchema,
  RateLimitErrorResponseSchema,
  type StudentProfile,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { User } from "firebase/auth";
import { type FormEvent, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const methodLabels: Record<DailyPlan["blocks"][number]["method"], string> = {
  ACTIVE_RECALL: "Active recall",
  SPACED_REPETITION: "Ôn cách quãng",
  GUIDED_EXAMPLE: "Ví dụ có hướng dẫn",
  TIMED_PRACTICE: "Luyện tập tính giờ",
  ERROR_REVIEW: "Chữa lỗi",
  INTERLEAVING: "Đan xen kiến thức",
  LIGHT_REVIEW: "Ôn nhẹ",
};

function currentDateInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

export function DailyPlanner({ user, profile }: { user: User; profile: StudentProfile }) {
  const [date, setDate] = useState(() => currentDateInTimezone(profile.timezone));
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    const form = new FormData(event.currentTarget);
    const availableMinutes = String(form.get("available_minutes")).trim();

    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/plans/daily`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${idToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          date,
          ...(availableMinutes ? { available_minutes: Number(availableMinutes) } : {}),
        }),
      });
      const body: unknown = await response.json();

      if (response.status === 401) {
        throw new Error(AuthenticationErrorResponseSchema.parse(body).message);
      }
      if (response.status === 400) {
        const error = ValidationErrorResponseSchema.parse(body);
        throw new Error(error.issues.map((issue) => issue.message).join(" "));
      }
      if (response.status === 404) {
        throw new Error(StudentProfileNotFoundErrorResponseSchema.parse(body).message);
      }
      if (response.status === 429) {
        throw new Error(RateLimitErrorResponseSchema.parse(body).message);
      }
      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const result = DailyPlanResponseSchema.parse(body);
      setPlan(result.plan);
      setStatus("success");
      setMessage(`Đã tạo kế hoạch phiên bản ${result.plan.version}.`);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể tạo kế hoạch.");
    }
  }

  async function handleLoad() {
    setStatus("loading");
    setMessage("");

    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/plans/daily?date=${encodeURIComponent(date)}`, {
        headers: { authorization: `Bearer ${idToken}` },
      });
      const body: unknown = await response.json();

      if (response.status === 401) {
        throw new Error(AuthenticationErrorResponseSchema.parse(body).message);
      }
      if (response.status === 400) {
        const error = ValidationErrorResponseSchema.parse(body);
        throw new Error(error.issues.map((issue) => issue.message).join(" "));
      }
      if (response.status === 404) {
        throw new Error(DailyPlanNotFoundErrorResponseSchema.parse(body).message);
      }
      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const result = DailyPlanResponseSchema.parse(body);
      setPlan(result.plan);
      setStatus("success");
      setMessage(`Đã tải kế hoạch phiên bản ${result.plan.version}.`);
    } catch (error) {
      setPlan(null);
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể tải kế hoạch.");
    }
  }

  return (
    <section className="daily-planner" aria-labelledby="daily-planner-title">
      <div className="planner-heading">
        <div>
          <p className="step-label">BƯỚC 03</p>
          <h2 id="daily-planner-title">Kế hoạch học hằng ngày</h2>
        </div>
        <span className="privacy-note">Deterministic v2 · wellness-first</span>
      </div>

      <form className="planner-controls" onSubmit={handleGenerate}>
        <label>
          Ngày lập kế hoạch
          <input
            name="plan_date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>
        <label>
          Giới hạn phút học
          <input
            name="available_minutes"
            type="number"
            min="25"
            max="720"
            placeholder="Theo khung giờ hồ sơ"
          />
        </label>
        <div className="planner-actions">
          <button type="submit" disabled={status === "loading"}>
            {status === "loading" ? "Đang xử lý..." : "Tạo kế hoạch"}
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={handleLoad}
            disabled={status === "loading"}
          >
            Tải kế hoạch đã lưu
          </button>
        </div>
      </form>

      {message ? (
        <p className={`form-message form-message--${status}`} role="status">
          {message}
        </p>
      ) : null}

      {plan ? (
        <div className="plan-result">
          <div className="plan-summary">
            <strong>{plan.total_study_minutes} phút học</strong>
            <span>{plan.blocks.length} block</span>
            <span>Phiên bản {plan.version}</span>
            <span>{plan.plan_status}</span>
            {plan.load_change_percent < 0 ? <span>{plan.load_change_percent}% tải</span> : null}
          </div>
          <ol className="plan-blocks">
            {plan.blocks.map((block) => (
              <li
                className={`plan-block plan-block--${block.intensity.toLowerCase()}`}
                key={block.block_id}
              >
                <div className="plan-block-time">
                  <strong>
                    {block.start_time}–{block.end_time}
                  </strong>
                  <span>{block.study_minutes} phút</span>
                </div>
                <div>
                  <strong>{block.subject}</strong>
                  <p>{block.topic}</p>
                  <small>
                    {methodLabels[block.method]} · Nghỉ {block.break_after_minutes} phút
                  </small>
                </div>
                <p className="plan-outcome">{block.expected_outcome}</p>
              </li>
            ))}
          </ol>
          <div className="plan-assumptions">
            <strong>Giả định hiện tại</strong>
            <ul>
              {plan.assumptions.map((assumption) => (
                <li key={assumption}>{assumption}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}
