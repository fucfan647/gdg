"use client";

import {
  AssessmentConflictErrorResponseSchema,
  AssessmentNotFoundErrorResponseSchema,
  type AssessmentSubmissionResult,
  AuthenticationErrorResponseSchema,
  MasteryResponseSchema,
  type MasteryState,
  type PracticeAssessment as PracticeAssessmentData,
  PracticeAssessmentResponseSchema,
  RateLimitErrorResponseSchema,
  type SubmitAssessmentRequest,
  SubmitAssessmentRequestSchema,
  SubmitAssessmentResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { User } from "firebase/auth";
import { type FormEvent, useEffect, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const subjects = [
  { code: "MATH", name: "Toán" },
  { code: "PHYSICS", name: "Vật lý" },
  { code: "CHEMISTRY", name: "Hóa học" },
] as const;

const questionTypeLabels = {
  MCQ_SINGLE: "Một đáp án",
  TRUE_FALSE_CLUSTER: "Cụm Đúng/Sai",
  SHORT_ANSWER: "Trả lời ngắn",
  ESSAY: "Tự luận",
  READING_COMPREHENSION: "Đọc hiểu",
} as const;

const gradingStatusLabels = {
  CORRECT: "Đúng",
  INCORRECT: "Chưa đúng",
  PARTIAL: "Đúng một phần",
  PENDING_REVIEW: "Chờ duyệt",
} as const;

async function fetchMastery(user: User) {
  const idToken = await user.getIdToken();
  const response = await fetch(`${apiUrl}/v1/mastery`, {
    headers: { authorization: `Bearer ${idToken}` },
  });
  const body: unknown = await response.json();
  if (!response.ok) {
    throw new Error(`API mastery trả về mã ${response.status}.`);
  }
  return MasteryResponseSchema.parse(body).items;
}

export function PracticeAssessment({ user }: { user: User }) {
  const [assessment, setAssessment] = useState<PracticeAssessmentData | null>(null);
  const [selectionPolicy, setSelectionPolicy] = useState("");
  const [submissionId, setSubmissionId] = useState("");
  const [result, setResult] = useState<AssessmentSubmissionResult | null>(null);
  const [mastery, setMastery] = useState<MasteryState[]>([]);
  const [masteryStatus, setMasteryStatus] = useState<"loading" | "ready" | "error">("loading");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let ignoreResult = false;
    setMasteryStatus("loading");
    fetchMastery(user)
      .then((items) => {
        if (!ignoreResult) {
          setMastery(items);
          setMasteryStatus("ready");
        }
      })
      .catch(() => {
        if (!ignoreResult) {
          setMasteryStatus("error");
        }
      });

    return () => {
      ignoreResult = true;
    };
  }, [user]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    const form = new FormData(event.currentTarget);

    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${apiUrl}/v1/assessments/practice`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${idToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          subject_code: String(form.get("assessment_subject")),
          question_count: Number(form.get("question_count")),
          difficulty_min: Number(form.get("difficulty_min")),
          difficulty_max: Number(form.get("difficulty_max")),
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
        throw new Error("Hãy tạo lại hồ sơ học tập trước khi làm bài.");
      }
      if (response.status === 429) {
        throw new Error(RateLimitErrorResponseSchema.parse(body).message);
      }
      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const practice = PracticeAssessmentResponseSchema.parse(body);
      setAssessment(practice.assessment);
      setSelectionPolicy(practice.selection_policy);
      setResult(null);
      setSubmissionId(practice.assessment ? crypto.randomUUID() : "");
      setStatus("success");
      setMessage(
        practice.assessment
          ? `Đã chọn ${practice.assessment.items.length} câu APPROVED. Đáp án đang được giữ kín.`
          : practice.retrieval_status === "WITHHELD_FOR_SAFETY"
            ? "Bài luyện đang tạm dừng để ưu tiên an toàn. Hãy làm theo hướng dẫn trong check-in."
            : "Chưa có câu hỏi APPROVED phù hợp bộ lọc. Hệ thống không tự bịa câu thay thế.",
      );
    } catch (error) {
      setAssessment(null);
      setSelectionPolicy("");
      setResult(null);
      setSubmissionId("");
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể tạo bài đánh giá.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assessment || !submissionId) {
      return;
    }

    setStatus("loading");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const responses: SubmitAssessmentRequest["responses"] = assessment.items.map((item) => {
      if (item.question_type === "MCQ_SINGLE") {
        return {
          assessment_item_id: item.assessment_item_id,
          response: {
            kind: "MCQ_SINGLE",
            selected_option_index: Number(form.get(`${item.assessment_item_id}_option`)),
          },
        };
      }
      if (item.question_type === "TRUE_FALSE_CLUSTER") {
        return {
          assessment_item_id: item.assessment_item_id,
          response: {
            kind: "TRUE_FALSE_CLUSTER",
            statements: item.statements.map(
              (_, index) => form.get(`${item.assessment_item_id}_statement_${index}`) === "true",
            ),
          },
        };
      }
      if (item.question_type === "SHORT_ANSWER") {
        return {
          assessment_item_id: item.assessment_item_id,
          response: {
            kind: "SHORT_ANSWER",
            text: String(form.get(`${item.assessment_item_id}_text`)),
          },
        };
      }
      if (item.question_type === "ESSAY") {
        return {
          assessment_item_id: item.assessment_item_id,
          response: {
            kind: "ESSAY",
            text: String(form.get(`${item.assessment_item_id}_text`)),
          },
        };
      }
      return {
        assessment_item_id: item.assessment_item_id,
        response: {
          kind: "READING_COMPREHENSION",
          text: String(form.get(`${item.assessment_item_id}_text`)),
        },
      };
    });

    try {
      const submission = SubmitAssessmentRequestSchema.parse({
        submission_id: submissionId,
        responses,
      });
      const idToken = await user.getIdToken();
      const response = await fetch(
        `${apiUrl}/v1/assessments/${assessment.assessment_id}/submissions`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${idToken}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(submission),
        },
      );
      const body: unknown = await response.json();

      if (response.status === 401) {
        throw new Error(AuthenticationErrorResponseSchema.parse(body).message);
      }
      if (response.status === 400) {
        const error = ValidationErrorResponseSchema.parse(body);
        throw new Error(error.issues.map((issue) => issue.message).join(" "));
      }
      if (response.status === 404) {
        throw new Error(AssessmentNotFoundErrorResponseSchema.parse(body).message);
      }
      if (response.status === 409) {
        throw new Error(AssessmentConflictErrorResponseSchema.parse(body).message);
      }
      if (response.status === 429) {
        throw new Error(RateLimitErrorResponseSchema.parse(body).message);
      }
      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const submissionResult = SubmitAssessmentResponseSchema.parse(body);
      setResult(submissionResult.result);
      setMasteryStatus("loading");
      fetchMastery(user)
        .then((items) => {
          setMastery(items);
          setMasteryStatus("ready");
        })
        .catch(() => setMasteryStatus("error"));
      setStatus("success");
      setMessage(
        submissionResult.replayed
          ? "Đã tải lại kết quả của lần nộp trước."
          : "Đã nộp bài; đáp án, lời giải và rubric hiện đã được mở.",
      );
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể nộp bài đánh giá.");
    }
  }

  const attemptsByItemId = new Map(
    result?.attempts.map((attempt) => [attempt.assessment_item_id, attempt]) ?? [],
  );

  return (
    <section className="practice-assessment" aria-labelledby="practice-assessment-title">
      <div className="planner-heading">
        <div>
          <p className="step-label">BƯỚC 05</p>
          <h2 id="practice-assessment-title">Bài đánh giá luyện tập</h2>
        </div>
        <span className="privacy-note">Không lộ đáp án trước khi nộp</span>
      </div>

      <form className="assessment-controls" onSubmit={handleCreate}>
        <label>
          Môn học
          <select name="assessment_subject" defaultValue="MATH">
            {subjects.map((subject) => (
              <option key={subject.code} value={subject.code}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Số câu
          <input name="question_count" type="number" min="1" max="15" defaultValue="5" required />
        </label>
        <label>
          Độ khó từ
          <input name="difficulty_min" type="number" min="1" max="5" defaultValue="1" required />
        </label>
        <label>
          Đến
          <input name="difficulty_max" type="number" min="1" max="5" defaultValue="5" required />
        </label>
        <button type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Đang xử lý..." : "Tạo bài luyện tập"}
        </button>
      </form>

      <div className="mastery-overview" aria-live="polite">
        <div className="mastery-heading">
          <strong>Mastery theo skill</strong>
          <span>elo-fractional-v1</span>
        </div>
        {masteryStatus === "loading" ? <p>Đang tải mastery...</p> : null}
        {masteryStatus === "error" ? <p>Chưa tải được mastery.</p> : null}
        {masteryStatus === "ready" && mastery.length === 0 ? (
          <p>Mastery sẽ xuất hiện sau attempt được chấm tự động đầu tiên.</p>
        ) : null}
        {mastery.length > 0 ? (
          <ul className="mastery-list">
            {mastery.map((item) => (
              <li key={item.skill_id}>
                <div>
                  <strong>{item.skill_id}</strong>
                  <span>
                    {Math.round(item.probability * 100)}% · {item.evidence_count} evidence
                  </span>
                </div>
                <div
                  className="mastery-track"
                  role="progressbar"
                  aria-label={`${item.skill_id} mastery`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(item.probability * 100)}
                >
                  <span style={{ width: `${item.probability * 100}%` }} />
                </div>
                <small>Độ bất định {Math.round(item.uncertainty * 100)}%</small>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {message ? (
        <p className={`form-message form-message--${status}`} role="status">
          {message}
        </p>
      ) : null}

      {assessment ? (
        <form className="assessment-sheet" onSubmit={handleSubmit}>
          <div className="assessment-summary">
            <strong>{assessment.items.length} câu hỏi</strong>
            <span>{assessment.subject_code}</span>
            <span>{selectionPolicy}</span>
            <span>{result ? "Đã nộp" : "Đang làm"}</span>
          </div>

          <ol className="assessment-questions">
            {assessment.items.map((item) => {
              const attempt = attemptsByItemId.get(item.assessment_item_id);

              return (
                <li className="assessment-question" key={item.assessment_item_id}>
                  <div className="question-meta">
                    <span>{questionTypeLabels[item.question_type]}</span>
                    <span>Độ khó {item.difficulty}/5</span>
                    <span>{item.estimated_minutes} phút</span>
                    <span>{item.selection_bucket}</span>
                    {item.mastery_probability === null ? null : (
                      <span>Mastery {Math.round(item.mastery_probability * 100)}%</span>
                    )}
                  </div>
                  {item.parent_context ? <blockquote>{item.parent_context}</blockquote> : null}
                  <h3>{item.stem}</h3>
                  <p className="question-preview">{item.explanation_preview}</p>
                  <p className="selection-reason">{item.selection_reason}</p>

                  {item.question_type === "MCQ_SINGLE" ? (
                    <div className="answer-options">
                      {item.options.map((option, index) => (
                        <label key={option}>
                          <input
                            name={`${item.assessment_item_id}_option`}
                            type="radio"
                            value={index}
                            disabled={result !== null}
                            required
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  ) : null}

                  {item.question_type === "TRUE_FALSE_CLUSTER" ? (
                    <div className="statement-list">
                      {item.statements.map((statement, index) => (
                        <fieldset key={statement}>
                          <legend>{statement}</legend>
                          <label>
                            <input
                              name={`${item.assessment_item_id}_statement_${index}`}
                              type="radio"
                              value="true"
                              disabled={result !== null}
                              required
                            />
                            Đúng
                          </label>
                          <label>
                            <input
                              name={`${item.assessment_item_id}_statement_${index}`}
                              type="radio"
                              value="false"
                              disabled={result !== null}
                              required
                            />
                            Sai
                          </label>
                        </fieldset>
                      ))}
                    </div>
                  ) : null}

                  {!["MCQ_SINGLE", "TRUE_FALSE_CLUSTER"].includes(item.question_type) ? (
                    <label className="written-answer">
                      Câu trả lời ({item.answer_format})
                      <textarea
                        name={`${item.assessment_item_id}_text`}
                        rows={item.question_type === "SHORT_ANSWER" ? 2 : 7}
                        disabled={result !== null}
                        required
                      />
                    </label>
                  ) : null}

                  <small className="question-source">{item.source_citation}</small>

                  {attempt ? (
                    <div
                      className={`attempt-result attempt-result--${attempt.grading_status.toLowerCase()}`}
                    >
                      <strong>
                        {gradingStatusLabels[attempt.grading_status]}
                        {attempt.score === null
                          ? ""
                          : ` · ${attempt.score}/${attempt.max_score} điểm`}
                      </strong>
                      {attempt.solution.kind === "MCQ_SINGLE" ? (
                        <p>
                          Đáp án:{" "}
                          {item.options[attempt.solution.correct_option_index] ?? "Không xác định"}
                        </p>
                      ) : null}
                      {attempt.solution.kind === "TRUE_FALSE_CLUSTER" ? (
                        <ol>
                          {item.statements.map((statement, index) => (
                            <li key={statement}>
                              {attempt.solution.kind === "TRUE_FALSE_CLUSTER" &&
                              attempt.solution.statements[index]
                                ? "Đúng"
                                : "Sai"}
                            </li>
                          ))}
                        </ol>
                      ) : null}
                      {attempt.solution.kind === "SHORT_ANSWER" ? (
                        <p>
                          Đáp án chấp nhận:{" "}
                          {attempt.solution.accepted_answers.join(", ") ||
                            attempt.solution.numeric_answer}
                        </p>
                      ) : null}
                      {attempt.solution.kind === "ESSAY" ||
                      attempt.solution.kind === "READING_COMPREHENSION" ? (
                        <div>
                          <p>Rubric chấm:</p>
                          <ul>
                            {attempt.solution.rubric.map((criterion) => (
                              <li key={criterion.criterion}>
                                <strong>{criterion.criterion}</strong> ({criterion.max_points}{" "}
                                điểm): {criterion.guidance}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {attempt.solution.explanation_steps.length > 0 ? (
                        <div>
                          <p>Lời giải:</p>
                          <ol>
                            {attempt.solution.explanation_steps.map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>

          {result ? (
            <div className="assessment-score">
              <strong>
                Điểm tự động: {result.auto_score}/{result.auto_max_score}
              </strong>
              <span>{result.pending_review_count} câu chờ duyệt</span>
            </div>
          ) : (
            <button type="submit" disabled={status === "loading"}>
              {status === "loading" ? "Đang nộp..." : "Nộp bài và mở lời giải"}
            </button>
          )}
        </form>
      ) : null}
    </section>
  );
}
