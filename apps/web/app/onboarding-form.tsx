"use client";

import {
  CreateStudentResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { type FormEvent, useState } from "react";

const subjects = [
  { code: "MATH", name: "Toán", current: 7.4, target: 9 },
  { code: "PHYSICS", name: "Vật lý", current: 8.1, target: 9 },
  { code: "CHEMISTRY", name: "Hóa học", current: 7, target: 9 },
] as const;

export function OnboardingForm() {
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setMessage("");

    const form = new FormData(event.currentTarget);
    const payload = {
      grade: 12,
      timezone: String(form.get("timezone")),
      available_time_windows: [
        {
          start: String(form.get("available_start")),
          end: String(form.get("available_end")),
        },
      ],
      target_sleep_window: {
        start: String(form.get("sleep_start")),
        end: String(form.get("sleep_end")),
      },
      admissions_goal: {
        exam_year: Number(form.get("exam_year")),
        subject_goals: subjects.map((subject) => ({
          subject_code: subject.code,
          subject_name: subject.name,
          current_score: Number(form.get(`${subject.code}_current`)),
          target_score: Number(form.get(`${subject.code}_target`)),
        })),
      },
    };

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
      const response = await fetch(`${apiUrl}/v1/students`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json();

      if (response.status === 400) {
        const error = ValidationErrorResponseSchema.parse(body);
        setStatus("error");
        setMessage(error.issues.map((issue) => issue.message).join(" "));
        return;
      }

      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const result = CreateStudentResponseSchema.parse(body);
      setStatus("success");
      setMessage(`Đã tạo hồ sơ ${result.student.student_id}`);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể tạo hồ sơ.");
    }
  }

  return (
    <form className="onboarding" onSubmit={handleSubmit}>
      <div className="form-heading">
        <div>
          <p className="step-label">BƯỚC 01</p>
          <h2>Tạo hồ sơ học tập</h2>
        </div>
        <span className="privacy-note">Không thu tên hoặc email</span>
      </div>

      <div className="field-grid">
        <label>
          Năm thi
          <input
            name="exam_year"
            type="number"
            min="2026"
            max="2100"
            defaultValue="2027"
            required
          />
        </label>
        <label>
          Múi giờ
          <input name="timezone" defaultValue="Asia/Ho_Chi_Minh" required />
        </label>
        <label>
          Có thể học từ
          <input name="available_start" type="time" defaultValue="19:00" required />
        </label>
        <label>
          Đến
          <input name="available_end" type="time" defaultValue="22:00" required />
        </label>
        <label>
          Bắt đầu ngủ
          <input name="sleep_start" type="time" defaultValue="23:00" required />
        </label>
        <label>
          Thức dậy
          <input name="sleep_end" type="time" defaultValue="06:30" required />
        </label>
      </div>

      <fieldset>
        <legend>Điểm hiện tại và mục tiêu</legend>
        <div className="score-grid">
          {subjects.map((subject) => (
            <div className="score-card" key={subject.code}>
              <strong>{subject.name}</strong>
              <label>
                Hiện tại
                <input
                  name={`${subject.code}_current`}
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  defaultValue={subject.current}
                  required
                />
              </label>
              <label>
                Mục tiêu
                <input
                  name={`${subject.code}_target`}
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  defaultValue={subject.target}
                  required
                />
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="form-actions">
        <button type="submit" disabled={status === "submitting"}>
          {status === "submitting" ? "Đang lưu..." : "Tạo hồ sơ ẩn danh"}
        </button>
        {message ? (
          <p className={`form-message form-message--${status}`} role="status">
            {message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
