import { describe, expect, it } from "vitest";

import {
  ContentQuestionInputSchema,
  ContentReviewDecisionRequestSchema,
  CreateContentSourceRequestSchema,
} from "./content.js";

const mcq = {
  source_id: "src_123e4567-e89b-12d3-a456-426614174000",
  source_revision: 1,
  parent_context: null,
  subject_code: "MATH",
  curriculum_version: "GDPT_2018",
  grade: 12,
  domain: "Giải tích",
  topic: "Đạo hàm",
  skills: [{ skill_id: "MATH_DERIVATIVE_01", weight: 1 }],
  cognitive_level: "APPLY",
  question_type: "MCQ_SINGLE",
  difficulty: 3,
  stem: "Chọn kết quả đúng.",
  options: ["0", "1", "2", "3"],
  statements: [],
  answer_format: "Chọn một đáp án.",
  estimated_minutes: 2,
  media_refs: [],
  formulas_latex: [],
  explanation_preview: "Kiểm tra quy tắc đạo hàm.",
  conflict_flag: false,
  solution: {
    kind: "MCQ_SINGLE",
    correct_option_index: 1,
    explanation_steps: ["Áp dụng quy tắc đạo hàm."],
    common_traps: [],
  },
} as const;

describe("content contracts", () => {
  it("requires provenance URL for an external source", () => {
    const source = {
      publisher: "Nhà xuất bản",
      source_url: null,
      source_year: 2026,
      source_citation: "Đề tham khảo 2026, câu 1.",
      license_status: "OPEN_LICENSE",
      checksum: "a".repeat(64),
    } as const;

    expect(CreateContentSourceRequestSchema.safeParse(source).success).toBe(false);
    expect(
      CreateContentSourceRequestSchema.safeParse({
        ...source,
        source_url: "https://example.test/source.pdf",
      }).success,
    ).toBe(true);
  });

  it("accepts a canonical MCQ and checks its private answer index", () => {
    expect(ContentQuestionInputSchema.safeParse(mcq).success).toBe(true);
    expect(
      ContentQuestionInputSchema.safeParse({
        ...mcq,
        solution: { ...mcq.solution, correct_option_index: 5 },
      }).success,
    ).toBe(false);
  });

  it("requires true-false answers to match statement count", () => {
    expect(
      ContentQuestionInputSchema.safeParse({
        ...mcq,
        question_type: "TRUE_FALSE_CLUSTER",
        options: [],
        statements: ["A", "B", "C"],
        solution: {
          kind: "TRUE_FALSE_CLUSTER",
          statements: [true, false],
          explanation_steps: [],
          common_traps: [],
        },
      }).success,
    ).toBe(false);
  });

  it("requires reading comprehension to include parent context", () => {
    const reading = {
      ...mcq,
      question_type: "READING_COMPREHENSION",
      options: [],
      solution: {
        kind: "READING_COMPREHENSION",
        rubric: [
          { criterion: "Dẫn chứng", max_points: 1, guidance: "Dùng dữ kiện trong đoạn đọc." },
        ],
        explanation_steps: [],
        common_traps: [],
      },
    } as const;

    expect(ContentQuestionInputSchema.safeParse(reading).success).toBe(false);
    expect(
      ContentQuestionInputSchema.safeParse({
        ...reading,
        parent_context: { content: "Đoạn đọc dùng chung.", media_refs: [] },
      }).success,
    ).toBe(true);
  });

  it("requires unique skill links whose weights sum to one", () => {
    expect(
      ContentQuestionInputSchema.safeParse({
        ...mcq,
        skills: [
          { skill_id: "MATH_DERIVATIVE_01", weight: 0.6 },
          { skill_id: "MATH_DERIVATIVE_01", weight: 0.4 },
        ],
      }).success,
    ).toBe(false);
    expect(
      ContentQuestionInputSchema.safeParse({
        ...mcq,
        skills: [
          { skill_id: "MATH_DERIVATIVE_01", weight: 0.7 },
          { skill_id: "MATH_FUNCTION_01", weight: 0.2 },
        ],
      }).success,
    ).toBe(false);
  });

  it("requires a review note for both approval and rejection", () => {
    expect(
      ContentReviewDecisionRequestSchema.safeParse({ decision: "APPROVE", note: "" }).success,
    ).toBe(false);
    expect(
      ContentReviewDecisionRequestSchema.safeParse({
        decision: "REJECT",
        note: "Đáp án chưa nhất quán với stem.",
      }).success,
    ).toBe(true);
  });
});
