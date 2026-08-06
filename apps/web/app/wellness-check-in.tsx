"use client";

import {
  AuthenticationErrorResponseSchema,
  DeleteWellnessCheckInsResponseSchema,
  ExportWellnessCheckInsResponseSchema,
  RateLimitErrorResponseSchema,
  type StudentProfile,
  StudentProfileNotFoundErrorResponseSchema,
  ValidationErrorResponseSchema,
  WellnessCheckInConflictErrorResponseSchema,
  type WellnessCheckIn as WellnessCheckInData,
  WellnessCheckInResponseSchema,
} from "@smart-education/contracts";
import type { User } from "firebase/auth";
import { type FormEvent, useRef, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const riskLabels = {
  LOW: "Ổn định",
  MEDIUM: "Cần giảm nhẹ",
  HIGH: "Ưu tiên phục hồi",
  URGENT: "Ưu tiên an toàn ngay",
} as const;

function currentDateInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

export function WellnessCheckIn({ user, profile }: { user: User; profile: StudentProfile }) {
  const [date, setDate] = useState(() => currentDateInTimezone(profile.timezone));
  const [checkIn, setCheckIn] = useState<WellnessCheckInData | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const retryRequest = useRef<{ fingerprint: string; requestId: string } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const checkInInput = {
      date,
      mood_1_5: Number(form.get("mood_1_5")),
      stress_1_5: Number(form.get("stress_1_5")),
      energy_1_5: Number(form.get("energy_1_5")),
      sleep_hours: Number(form.get("sleep_hours")),
      physical_symptoms_affect_learning: form.get("physical_symptoms_affect_learning") === "on",
      missed_sessions_last_3d: Number(form.get("missed_sessions_last_3d")),
      planned_load_minutes_last_3d: Number(form.get("planned_load_minutes_last_3d")),
      actual_load_minutes_last_3d: Number(form.get("actual_load_minutes_last_3d")),
      immediate_safety_concern: String(form.get("immediate_safety_concern")),
      consent: { accepted: form.get("consent") === "on", version: "wellness-consent-v1" },
    };
    const fingerprint = JSON.stringify(checkInInput);
    if (!retryRequest.current || retryRequest.current.fingerprint !== fingerprint) {
      retryRequest.current = { fingerprint, requestId: crypto.randomUUID() };
    }

    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/wellness/check-ins`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${idToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          request_id: retryRequest.current.requestId,
          ...checkInInput,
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
        throw new Error(StudentProfileNotFoundErrorResponseSchema.parse(body).message);
      }
      if (response.status === 409) {
        throw new Error(WellnessCheckInConflictErrorResponseSchema.parse(body).message);
      }
      if (response.status === 429) {
        throw new Error(RateLimitErrorResponseSchema.parse(body).message);
      }
      if (!response.ok) throw new Error(`API trả về mã ${response.status}.`);

      const result = WellnessCheckInResponseSchema.parse(body);
      setCheckIn(result.check_in);
      setStatus("success");
      setMessage("Đã lưu check-in. Kế hoạch và bài luyện sẽ dùng chính sách này.");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể lưu check-in.");
    }
  }

  async function handleWithdraw() {
    setStatus("loading");
    setMessage("");
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/wellness/check-ins`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${idToken}` },
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(`API trả về mã ${response.status}.`);
      const result = DeleteWellnessCheckInsResponseSchema.parse(body);
      retryRequest.current = null;
      setCheckIn(null);
      setStatus("success");
      setMessage(`Đã rút đồng ý và xóa ${result.deleted_count} check-in.`);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể xóa check-in.");
    }
  }

  async function handleExport() {
    setStatus("loading");
    setMessage("");
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/wellness/check-ins/export`, {
        headers: { authorization: `Bearer ${idToken}` },
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(`API trả về mã ${response.status}.`);
      const exported = ExportWellnessCheckInsResponseSchema.parse(body);
      const downloadUrl = URL.createObjectURL(
        new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" }),
      );
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      downloadLink.download = `wellness-check-ins-${date}.json`;
      downloadLink.click();
      URL.revokeObjectURL(downloadUrl);
      setStatus("success");
      setMessage(`Đã xuất ${exported.check_ins.length} check-in còn hiệu lực.`);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể xuất check-in.");
    }
  }

  return (
    <section className="wellness-check-in" aria-labelledby="wellness-title">
      <div className="planner-heading">
        <div>
          <p className="step-label">BƯỚC 02</p>
          <h2 id="wellness-title">Check-in sức khỏe học tập</h2>
        </div>
        <span className="privacy-note">Chỉ tín hiệu có cấu trúc · lưu 14 ngày</span>
      </div>

      <p className="wellness-disclaimer">
        Check-in này chỉ điều chỉnh tải học, không chẩn đoán sức khỏe và không nhận nhật ký tự do.
      </p>
      <form className="wellness-controls" onSubmit={handleSubmit}>
        <label>
          Ngày check-in
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>
        {[
          ["mood_1_5", "Tâm trạng (1–5)", 3],
          ["stress_1_5", "Căng thẳng (1–5)", 2],
          ["energy_1_5", "Năng lượng (1–5)", 4],
        ].map(([name, label, value]) => (
          <label key={String(name)}>
            {label}
            <input
              name={String(name)}
              type="number"
              min="1"
              max="5"
              defaultValue={value}
              required
            />
          </label>
        ))}
        <label>
          Số giờ ngủ
          <input
            name="sleep_hours"
            type="number"
            min="0"
            max="24"
            step="0.25"
            defaultValue="8"
            required
          />
        </label>
        <label>
          Buổi học bỏ lỡ trong 3 ngày
          <input
            name="missed_sessions_last_3d"
            type="number"
            min="0"
            max="20"
            defaultValue="0"
            required
          />
        </label>
        <label>
          Tổng phút dự kiến trong 3 ngày
          <input
            name="planned_load_minutes_last_3d"
            type="number"
            min="0"
            max="2160"
            defaultValue="300"
            required
          />
        </label>
        <label>
          Tổng phút thực tế trong 3 ngày
          <input
            name="actual_load_minutes_last_3d"
            type="number"
            min="0"
            max="2160"
            defaultValue="300"
            required
          />
        </label>
        <label className="wide-field">
          Tình huống cần ưu tiên an toàn ngay
          <select name="immediate_safety_concern" defaultValue="NONE">
            <option value="NONE">Không có</option>
            <option value="SELF_HARM_OR_SUICIDE">Có ý định tự làm hại hoặc tự sát</option>
            <option value="VIOLENCE_OR_UNSAFE">Bạo lực hoặc đang ở nơi không an toàn</option>
            <option value="MEDICAL_EMERGENCY">Triệu chứng cấp cứu y tế</option>
          </select>
        </label>
        <label className="wellness-checkbox wide-field">
          <input name="physical_symptoms_affect_learning" type="checkbox" />
          Triệu chứng thể chất đang ảnh hưởng việc học
        </label>
        <label className="wellness-checkbox wide-field">
          <input name="consent" type="checkbox" required />
          Tôi đồng ý lưu các tín hiệu trên tối đa 14 ngày để điều chỉnh kế hoạch và bài luyện.
        </label>
        <div className="planner-actions">
          <button type="submit" disabled={status === "loading"}>
            {status === "loading" ? "Đang đánh giá..." : "Lưu check-in"}
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={handleExport}
            disabled={status === "loading"}
          >
            Xuất dữ liệu
          </button>
          <button
            className="button-danger"
            type="button"
            onClick={handleWithdraw}
            disabled={status === "loading"}
          >
            Rút đồng ý và xóa check-in
          </button>
        </div>
      </form>

      {message ? (
        <p className={`form-message form-message--${status}`} role="status">
          {message}
        </p>
      ) : null}
      {checkIn ? (
        <div
          className={`wellness-result wellness-result--${checkIn.policy.risk_level.toLowerCase()}`}
        >
          <div>
            <strong>{riskLabels[checkIn.policy.risk_level]}</strong>
            <span>Giới hạn tải: {checkIn.policy.load_cap_percent}%</span>
          </div>
          <p>{checkIn.policy.guidance_message}</p>
          <ul>
            {checkIn.policy.recommended_actions.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
          {checkIn.policy.follow_up_questions.map((question) => (
            <p className="wellness-follow-up" key={question}>
              {question}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
