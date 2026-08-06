"use client";

import {
  ContentQuestionInputSchema,
  ContentQuestionResponseSchema,
  type ContentQuestionRevision,
  ContentReviewQueueResponseSchema,
  ContentSourceResponseSchema,
} from "@smart-education/contracts";
import type { User } from "firebase/auth";
import { type FormEvent, useEffect, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const initialDraft = {
  source_id: "src_00000000-0000-0000-0000-000000000000",
  source_revision: 1,
  parent_context: null,
  subject_code: "MATH",
  curriculum_version: "GDPT-2018",
  grade: 12,
  domain: "Giải tích",
  topic: "Đạo hàm",
  skills: [{ skill_id: "MATH_DERIVATIVE", weight: 1 }],
  cognitive_level: "APPLY",
  question_type: "MCQ_SINGLE",
  difficulty: 2,
  stem: "Đạo hàm của hàm số y = x² là gì?",
  options: ["2x", "x", "x²", "2"],
  statements: [],
  answer_format: "Chọn một đáp án",
  estimated_minutes: 2,
  media_refs: [],
  formulas_latex: ["y=x^2"],
  explanation_preview: "Áp dụng quy tắc đạo hàm lũy thừa.",
  conflict_flag: false,
  solution: {
    kind: "MCQ_SINGLE",
    correct_option_index: 0,
    explanation_steps: ["Dùng công thức (x^n)' = n.x^(n-1)."],
    common_traps: ["Nhầm đạo hàm x² bằng x."],
  },
};

export function ContentReviewerConsole({ user }: { user: User }) {
  const [access, setAccess] = useState<"checking" | "ready" | "forbidden" | "error">("checking");
  const [queue, setQueue] = useState<ContentQuestionRevision[]>([]);
  const [draftJson, setDraftJson] = useState(JSON.stringify(initialDraft, null, 2));
  const [revisionQuestionId, setRevisionQuestionId] = useState("");
  const [lastDraft, setLastDraft] = useState<ContentQuestionRevision | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");

  useEffect(() => {
    let ignoreResult = false;
    user
      .getIdToken()
      .then((idToken) =>
        fetch(`${apiUrl}/v1/content/review-queue`, {
          headers: { authorization: `Bearer ${idToken}` },
        }),
      )
      .then(async (response) => {
        if (ignoreResult) {
          return;
        }
        if (response.status === 403) {
          setAccess("forbidden");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          throw new Error(`API trả về mã ${response.status}.`);
        }
        setQueue(ContentReviewQueueResponseSchema.parse(body).items);
        setAccess("ready");
      })
      .catch((error) => {
        if (!ignoreResult) {
          setAccess("error");
          setMessage(error instanceof Error ? error.message : "Không thể kiểm tra quyền reviewer.");
          setMessageKind("error");
        }
      });

    return () => {
      ignoreResult = true;
    };
  }, [user]);

  if (access === "forbidden") {
    return null;
  }

  async function callContentApi(path: string, method: "GET" | "POST", body?: unknown) {
    const idToken = await user.getIdToken();
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${idToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const responseBody: unknown = await response.json();
    if (!response.ok) {
      const parsedError = responseBody as { message?: string; issues?: Array<{ message: string }> };
      throw new Error(
        parsedError.message ??
          parsedError.issues?.map((issue) => issue.message).join(" ") ??
          `API trả về mã ${response.status}.`,
      );
    }
    return responseBody;
  }

  async function refreshQueue() {
    const body = await callContentApi("/v1/content/review-queue", "GET");
    setQueue(ContentReviewQueueResponseSchema.parse(body).items);
  }

  async function handleCreateSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData(formElement);
      const sourceYear = String(form.get("source_year")).trim();
      const body = await callContentApi("/v1/content/sources", "POST", {
        publisher: String(form.get("publisher")),
        source_url: String(form.get("source_url")).trim() || null,
        source_year: sourceYear ? Number(sourceYear) : null,
        source_citation: String(form.get("source_citation")),
        license_status: String(form.get("license_status")),
        checksum: String(form.get("checksum")),
      });
      const createdSource = ContentSourceResponseSchema.parse(body).source;
      const currentDraft = JSON.parse(draftJson) as Record<string, unknown>;
      setDraftJson(
        JSON.stringify({ ...currentDraft, source_id: createdSource.source_id }, null, 2),
      );
      setMessage(`Đã đăng ký nguồn ${createdSource.source_id} và điền source_id vào draft.`);
      setMessageKind("success");
      formElement.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể đăng ký nguồn.");
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const parsedDraft = ContentQuestionInputSchema.parse(JSON.parse(draftJson));
      const path = revisionQuestionId.trim()
        ? `/v1/content/questions/${revisionQuestionId.trim()}/revisions`
        : "/v1/content/questions";
      const body = await callContentApi(path, "POST", parsedDraft);
      const createdQuestion = ContentQuestionResponseSchema.parse(body).question;
      setLastDraft(createdQuestion);
      setMessage(
        `Đã tạo ${revisionQuestionId.trim() ? `revision ${createdQuestion.revision}` : "câu hỏi"} ${createdQuestion.question_id}.`,
      );
      setMessageKind("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo draft.");
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  }

  async function submitLastDraft() {
    if (!lastDraft) {
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const body = await callContentApi(
        `/v1/content/question-revisions/${lastDraft.question_revision_id}/submit-review`,
        "POST",
      );
      const submitted = ContentQuestionResponseSchema.parse(body).question;
      setLastDraft(submitted);
      await refreshQueue();
      setMessage(`Đã gửi revision ${submitted.question_revision_id} vào hàng chờ duyệt.`);
      setMessageKind("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể gửi duyệt.");
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  }

  async function reviewQuestion(questionRevisionId: string, decision: "APPROVE" | "REJECT") {
    setBusy(true);
    setMessage("");
    try {
      const body = await callContentApi(
        `/v1/content/question-revisions/${questionRevisionId}/review`,
        "POST",
        { decision, note: reviewNotes[questionRevisionId] ?? "" },
      );
      const reviewed = ContentQuestionResponseSchema.parse(body).question;
      await refreshQueue();
      setMessage(
        decision === "APPROVE"
          ? `Đã phát hành ${reviewed.question_id} revision ${reviewed.revision}.`
          : `Đã từ chối revision ${reviewed.question_revision_id}.`,
      );
      setMessageKind("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể ghi quyết định duyệt.");
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="content-reviewer" aria-labelledby="content-reviewer-title">
      <div className="planner-heading">
        <div>
          <p className="step-label">CONTENT REVIEW</p>
          <h2 id="content-reviewer-title">Nhập và duyệt ngân hàng câu hỏi</h2>
        </div>
        <span className="privacy-note">
          {access === "checking" ? "Đang kiểm tra quyền" : "content_reviewer"}
        </span>
      </div>

      {access === "error" ? (
        <p className="form-message form-message--error" role="alert">
          {message}
        </p>
      ) : null}

      {access === "ready" ? (
        <>
          <form className="reviewer-panel" onSubmit={handleCreateSource}>
            <h3>1. Đăng ký provenance nguồn</h3>
            <div className="field-grid">
              <label>
                Nhà xuất bản / nhóm biên soạn
                <input name="publisher" required />
              </label>
              <label>
                Trạng thái bản quyền
                <select name="license_status" defaultValue="INTERNAL_AUTHORED">
                  <option value="INTERNAL_AUTHORED">Nội bộ tự biên soạn</option>
                  <option value="OWNED">Sở hữu</option>
                  <option value="OPEN_LICENSE">Giấy phép mở</option>
                  <option value="PERMISSION_GRANTED">Được cấp phép</option>
                </select>
              </label>
              <label>
                URL nguồn ngoài (nếu có)
                <input name="source_url" type="url" />
              </label>
              <label>
                Năm nguồn
                <input name="source_year" type="number" min="1900" max="2100" />
              </label>
              <label className="wide-field">
                Trích dẫn
                <input name="source_citation" required />
              </label>
              <label className="wide-field">
                SHA-256
                <input name="checksum" pattern="[0-9a-f]{64}" required />
              </label>
            </div>
            <button type="submit" disabled={busy}>
              Đăng ký nguồn
            </button>
          </form>

          <form className="reviewer-panel" onSubmit={handleCreateDraft}>
            <h3>2. Tạo draft chuẩn hóa</h3>
            <label>
              question_id khi tạo revision mới (để trống nếu là câu mới)
              <input
                value={revisionQuestionId}
                onChange={(event) => setRevisionQuestionId(event.target.value)}
                placeholder="que_..."
              />
            </label>
            <label>
              Canonical question JSON
              <textarea
                className="content-json"
                value={draftJson}
                onChange={(event) => setDraftJson(event.target.value)}
                spellCheck={false}
              />
            </label>
            <div className="planner-actions">
              <button type="submit" disabled={busy}>
                Tạo draft
              </button>
              {lastDraft?.validation_status === "DRAFT" ? (
                <button type="button" className="button-secondary" onClick={submitLastDraft}>
                  Gửi draft gần nhất để duyệt
                </button>
              ) : null}
            </div>
          </form>

          <div className="reviewer-panel">
            <div className="review-queue-heading">
              <h3>3. Hàng chờ duyệt ({queue.length})</h3>
              <button type="button" className="button-secondary" onClick={refreshQueue}>
                Làm mới
              </button>
            </div>
            <div className="review-queue">
              {queue.length === 0 ? <p>Chưa có revision nào đang chờ duyệt.</p> : null}
              {queue.map((item) => (
                <article className="review-card" key={item.question_revision_id}>
                  <div className="question-meta">
                    <span>{item.subject_code}</span>
                    <span>{item.question_type}</span>
                    <span>Độ khó {item.difficulty}</span>
                    <span>Revision {item.revision}</span>
                  </div>
                  <h4>{item.stem}</h4>
                  <p className="question-source">
                    Nguồn: {item.source.source_citation} · {item.source.license_status}
                  </p>
                  {item.options.length > 0 ? (
                    <ol>
                      {item.options.map((option) => (
                        <li key={option}>{option}</li>
                      ))}
                    </ol>
                  ) : null}
                  <pre>{JSON.stringify(item.solution, null, 2)}</pre>
                  <label>
                    Ghi chú bắt buộc
                    <textarea
                      value={reviewNotes[item.question_revision_id] ?? ""}
                      onChange={(event) =>
                        setReviewNotes((notes) => ({
                          ...notes,
                          [item.question_revision_id]: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <div className="planner-actions">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => reviewQuestion(item.question_revision_id, "APPROVE")}
                    >
                      Phê duyệt và phát hành
                    </button>
                    <button
                      type="button"
                      className="button-danger"
                      disabled={busy}
                      onClick={() => reviewQuestion(item.question_revision_id, "REJECT")}
                    >
                      Từ chối
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {message ? (
            <p className={`form-message form-message--${messageKind}`} role="status">
              {message}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
