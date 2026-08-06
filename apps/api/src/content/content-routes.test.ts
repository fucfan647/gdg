import {
  ContentQuestionInputSchema,
  ContentQuestionResponseSchema,
  ContentQuestionRevisionSchema,
  ContentReviewQueueResponseSchema,
  ContentSourceResponseSchema,
  ContentSourceSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import { registerContentRoutes } from "./content-routes.js";
import type { ContentStore } from "./content-store.js";

const sourceId = "src_123e4567-e89b-12d3-a456-426614174000";
const questionId = "que_123e4567-e89b-12d3-a456-426614174000";
const questionRevisionId = "qrv_123e4567-e89b-12d3-a456-426614174000";

const sourceRequest = {
  publisher: "Nhóm nội dung nội bộ",
  source_url: null,
  source_year: 2026,
  source_citation: "Bộ câu hỏi nội bộ Toán 12, bản 1",
  license_status: "INTERNAL_AUTHORED" as const,
  checksum: "a".repeat(64),
};

const source = ContentSourceSchema.parse({
  ...sourceRequest,
  source_id: sourceId,
  created_by: "reviewer-123",
  created_at: "2026-08-06T06:00:00.000Z",
});

const questionInput = ContentQuestionInputSchema.parse({
  source_id: sourceId,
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
});

const question = ContentQuestionRevisionSchema.parse({
  ...questionInput,
  source,
  question_revision_id: questionRevisionId,
  question_id: questionId,
  revision: 1,
  content_hash: "b".repeat(64),
  validation_status: "DRAFT",
  is_current: false,
  visibility: "PRIVATE",
  created_by: "reviewer-123",
  reviewer_id: null,
  review_note: null,
  submitted_for_review_at: null,
  reviewed_at: null,
  created_at: "2026-08-06T06:10:00.000Z",
});

const reviewerAuth: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({
    userId: "reviewer-123",
    isContentReviewer: true,
  })),
};

function createContentStore(overrides: Partial<ContentStore> = {}): ContentStore {
  return {
    createSource: vi.fn(async () => ({ kind: "created" as const, source })),
    createQuestion: vi.fn(async () => ({ kind: "created" as const, question })),
    createRevision: vi.fn(async () => ({ kind: "created" as const, question })),
    submitForReview: vi.fn(async () => ({ kind: "updated" as const, question })),
    listReviewQueue: vi.fn(async () => [question]),
    review: vi.fn(async () => ({ kind: "updated" as const, question })),
    ...overrides,
  };
}

describe("content reviewer authorization", () => {
  it("rejects a signed-in user without the content_reviewer claim", async () => {
    const listReviewQueue = vi.fn<ContentStore["listReviewQueue"]>();
    const app = await buildApp();
    await registerContentRoutes(app, createContentStore({ listReviewQueue }), {
      verifyIdToken: vi.fn(async () => ({
        userId: "student-123",
        isContentReviewer: false,
      })),
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/content/review-queue",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: "FORBIDDEN" });
    expect(listReviewQueue).not.toHaveBeenCalled();
  });
});

describe("POST /v1/content/sources", () => {
  it("registers provenance for an internally authored source", async () => {
    const createSource = vi.fn(async () => ({ kind: "created" as const, source }));
    const app = await buildApp();
    await registerContentRoutes(app, createContentStore({ createSource }), reviewerAuth);

    const response = await app.inject({
      method: "POST",
      url: "/v1/content/sources",
      headers: { authorization: "Bearer valid-token" },
      payload: sourceRequest,
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(ContentSourceResponseSchema.parse(response.json()).source.source_id).toBe(sourceId);
    expect(createSource).toHaveBeenCalledWith("reviewer-123", sourceRequest);
  });

  it("requires a URL for external sources", async () => {
    const createSource = vi.fn<ContentStore["createSource"]>();
    const app = await buildApp();
    await registerContentRoutes(app, createContentStore({ createSource }), reviewerAuth);

    const response = await app.inject({
      method: "POST",
      url: "/v1/content/sources",
      headers: { authorization: "Bearer valid-token" },
      payload: { ...sourceRequest, license_status: "OPEN_LICENSE" },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(ValidationErrorResponseSchema.parse(response.json()).error).toBe("INVALID_REQUEST");
    expect(createSource).not.toHaveBeenCalled();
  });

  it("reports a duplicate checksum", async () => {
    const app = await buildApp();
    await registerContentRoutes(
      app,
      createContentStore({ createSource: vi.fn(async () => ({ kind: "conflict" as const })) }),
      reviewerAuth,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/content/sources",
      headers: { authorization: "Bearer valid-token" },
      payload: sourceRequest,
    });
    await app.close();

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: "SOURCE_ALREADY_EXISTS" });
  });
});

describe("content question workflow", () => {
  it("creates a private draft after structural quality gates pass", async () => {
    const createQuestion = vi.fn(async () => ({ kind: "created" as const, question }));
    const app = await buildApp();
    await registerContentRoutes(app, createContentStore({ createQuestion }), reviewerAuth);

    const response = await app.inject({
      method: "POST",
      url: "/v1/content/questions",
      headers: { authorization: "Bearer valid-token" },
      payload: questionInput,
    });
    await app.close();

    expect(response.statusCode).toBe(201);
    expect(ContentQuestionResponseSchema.parse(response.json()).question.validation_status).toBe(
      "DRAFT",
    );
    expect(createQuestion).toHaveBeenCalledWith("reviewer-123", questionInput);
  });

  it("does not create a draft for an unknown source", async () => {
    const app = await buildApp();
    await registerContentRoutes(
      app,
      createContentStore({
        createQuestion: vi.fn(async () => ({ kind: "source_not_found" as const })),
      }),
      reviewerAuth,
    );

    const response = await app.inject({
      method: "POST",
      url: "/v1/content/questions",
      headers: { authorization: "Bearer valid-token" },
      payload: questionInput,
    });
    await app.close();

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "SOURCE_NOT_FOUND" });
  });

  it("submits drafts, reads the queue, and records a review decision", async () => {
    const inReview = ContentQuestionRevisionSchema.parse({
      ...question,
      validation_status: "IN_REVIEW",
      submitted_for_review_at: "2026-08-06T06:20:00.000Z",
    });
    const approved = ContentQuestionRevisionSchema.parse({
      ...inReview,
      validation_status: "APPROVED",
      is_current: true,
      visibility: "STUDENT",
      reviewer_id: "reviewer-123",
      review_note: "Đạt các gate và có lời giải rõ ràng.",
      reviewed_at: "2026-08-06T06:30:00.000Z",
    });
    const store = createContentStore({
      submitForReview: vi.fn(async () => ({ kind: "updated" as const, question: inReview })),
      listReviewQueue: vi.fn(async () => [inReview]),
      review: vi.fn(async () => ({ kind: "updated" as const, question: approved })),
    });
    const app = await buildApp();
    await registerContentRoutes(app, store, reviewerAuth);

    const submitResponse = await app.inject({
      method: "POST",
      url: `/v1/content/question-revisions/${questionRevisionId}/submit-review`,
      headers: { authorization: "Bearer valid-token" },
    });
    const queueResponse = await app.inject({
      method: "GET",
      url: "/v1/content/review-queue",
      headers: { authorization: "Bearer valid-token" },
    });
    const reviewResponse = await app.inject({
      method: "POST",
      url: `/v1/content/question-revisions/${questionRevisionId}/review`,
      headers: { authorization: "Bearer valid-token" },
      payload: { decision: "APPROVE", note: "Đạt các gate và có lời giải rõ ràng." },
    });
    await app.close();

    expect(submitResponse.statusCode).toBe(200);
    expect(
      ContentQuestionResponseSchema.parse(submitResponse.json()).question.validation_status,
    ).toBe("IN_REVIEW");
    expect(ContentReviewQueueResponseSchema.parse(queueResponse.json()).items).toHaveLength(1);
    expect(reviewResponse.statusCode).toBe(200);
    expect(ContentQuestionResponseSchema.parse(reviewResponse.json()).question.is_current).toBe(
      true,
    );
    expect(store.review).toHaveBeenCalledWith("reviewer-123", questionRevisionId, {
      decision: "APPROVE",
      note: "Đạt các gate và có lời giải rõ ràng.",
    });
  });

  it("rejects a review decision without a note", async () => {
    const review = vi.fn<ContentStore["review"]>();
    const app = await buildApp();
    await registerContentRoutes(app, createContentStore({ review }), reviewerAuth);

    const response = await app.inject({
      method: "POST",
      url: `/v1/content/question-revisions/${questionRevisionId}/review`,
      headers: { authorization: "Bearer valid-token" },
      payload: { decision: "REJECT", note: "" },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(review).not.toHaveBeenCalled();
  });
});
