import { describe, expect, it } from "vitest";

import {
  AssessmentQuestionSchema,
  AssessmentSubmissionResultSchema,
  CreatePracticeAssessmentRequestSchema,
  PracticeAssessmentResponseSchema,
  SubmitAssessmentRequestSchema,
} from "./assessment.js";

const question = {
  assessment_item_id: "itm_123e4567-e89b-12d3-a456-426614174000",
  question_id: "que_123e4567-e89b-12d3-a456-426614174000",
  source_id: "src_123e4567-e89b-12d3-a456-426614174000",
  parent_context: null,
  subject_code: "MATH",
  subject: "Toán",
  topic: "Đạo hàm",
  skill_id: "MATH_DERIVATIVE_01",
  question_type: "MCQ_SINGLE",
  difficulty: 3,
  stem: "Giá trị đạo hàm cần chọn là gì?",
  options: ["0", "1", "2", "3"],
  statements: [],
  answer_format: "Chọn một đáp án.",
  estimated_minutes: 2,
  selection_bucket: "TARGET",
  mastery_probability: 0.42,
  selection_reason: "Khớp bộ lọc Toán và độ khó 1–5.",
  source_citation: "Nguồn nội bộ đã duyệt, câu 1.",
  explanation_preview: "Kiểm tra quy tắc đạo hàm cơ bản.",
  solution_available: true,
} as const;

describe("assessment contracts", () => {
  it("accepts a safe pre-submit question and rejects private answer leakage", () => {
    expect(AssessmentQuestionSchema.parse(question).question_type).toBe("MCQ_SINGLE");
    expect(
      AssessmentQuestionSchema.safeParse({ ...question, answer_key_private: { index: 1 } }).success,
    ).toBe(false);
  });

  it("enforces the content fields required by each question type", () => {
    expect(AssessmentQuestionSchema.safeParse({ ...question, options: [] }).success).toBe(false);
    expect(
      AssessmentQuestionSchema.safeParse({
        ...question,
        question_type: "TRUE_FALSE_CLUSTER",
        options: [],
        statements: ["Mệnh đề A", "Mệnh đề B"],
      }).success,
    ).toBe(true);
  });

  it("applies request defaults and rejects reversed difficulty bounds", () => {
    expect(CreatePracticeAssessmentRequestSchema.parse({ subject_code: "MATH" })).toMatchObject({
      question_count: 5,
      difficulty_min: 1,
      difficulty_max: 5,
    });
    expect(
      CreatePracticeAssessmentRequestSchema.safeParse({
        subject_code: "MATH",
        difficulty_min: 4,
        difficulty_max: 2,
      }).success,
    ).toBe(false);
  });

  it("requires retrieval status and assessment presence to agree", () => {
    expect(
      PracticeAssessmentResponseSchema.safeParse({
        retrieval_status: "NO_VERIFIED_QUESTION",
        selection_policy: "mastery-70-20-10-v1",
        assessment: null,
      }).success,
    ).toBe(true);
    expect(
      PracticeAssessmentResponseSchema.safeParse({
        retrieval_status: "OK",
        selection_policy: "mastery-70-20-10-v1",
        assessment: null,
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate item responses in one submission", () => {
    const response = {
      assessment_item_id: question.assessment_item_id,
      response: { kind: "MCQ_SINGLE", selected_option_index: 1 },
    } as const;
    expect(
      SubmitAssessmentRequestSchema.safeParse({
        submission_id: "123e4567-e89b-12d3-a456-426614174000",
        responses: [response, response],
      }).success,
    ).toBe(false);
  });

  it("validates automatic score totals and pending review counts", () => {
    const result = {
      assessment_id: "asm_123e4567-e89b-12d3-a456-426614174000",
      status: "SUBMITTED",
      submission_id: "123e4567-e89b-12d3-a456-426614174000",
      auto_score: 1,
      auto_max_score: 1,
      pending_review_count: 1,
      attempts: [
        {
          attempt_id: "att_123e4567-e89b-12d3-a456-426614174000",
          assessment_item_id: question.assessment_item_id,
          question_id: question.question_id,
          grading_status: "CORRECT",
          score: 1,
          max_score: 1,
          solution: {
            kind: "MCQ_SINGLE",
            correct_option_index: 1,
            explanation_steps: ["Áp dụng quy tắc đạo hàm."],
            common_traps: [],
          },
        },
        {
          attempt_id: "att_223e4567-e89b-12d3-a456-426614174000",
          assessment_item_id: "itm_223e4567-e89b-12d3-a456-426614174000",
          question_id: "que_223e4567-e89b-12d3-a456-426614174000",
          grading_status: "PENDING_REVIEW",
          score: null,
          max_score: 1,
          solution: {
            kind: "ESSAY",
            rubric: [
              {
                criterion: "Lập luận",
                max_points: 1,
                guidance: "Nêu được luận điểm và bằng chứng.",
              },
            ],
            explanation_steps: [],
            common_traps: [],
          },
        },
      ],
      submitted_at: "2026-08-06T10:00:00.000Z",
    } as const;

    expect(AssessmentSubmissionResultSchema.safeParse(result).success).toBe(true);
    expect(
      AssessmentSubmissionResultSchema.safeParse({ ...result, pending_review_count: 0 }).success,
    ).toBe(false);
  });
});
