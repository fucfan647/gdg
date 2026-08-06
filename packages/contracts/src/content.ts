import { z } from "zod";

import {
  AssessmentSubjectCodeSchema,
  QuestionTypeSchema,
  RevealedSolutionSchema,
} from "./assessment.js";

export const ContentLicenseStatusSchema = z.enum([
  "OWNED",
  "OPEN_LICENSE",
  "PERMISSION_GRANTED",
  "INTERNAL_AUTHORED",
]);

export const CreateContentSourceRequestSchema = z
  .object({
    publisher: z.string().trim().min(1).max(160),
    source_url: z.url().max(2_000).nullable(),
    source_year: z.number().int().min(1900).max(2100).nullable(),
    source_citation: z.string().trim().min(1).max(500),
    license_status: ContentLicenseStatusSchema,
    checksum: z
      .string()
      .regex(/^[0-9a-f]{64}$/, "checksum phải là SHA-256 gồm 64 ký tự hex thường."),
  })
  .strict()
  .superRefine((source, context) => {
    if (source.license_status !== "INTERNAL_AUTHORED" && !source.source_url) {
      context.addIssue({
        code: "custom",
        path: ["source_url"],
        message: "Nguồn bên ngoài phải có URL provenance.",
      });
    }
  });

export const ContentSourceSchema = CreateContentSourceRequestSchema.safeExtend({
  source_id: z.string().regex(/^src_[0-9a-f-]{36}$/),
  created_by: z.string().trim().min(1).max(128),
  created_at: z.iso.datetime(),
});

const ContentParentContextSchema = z
  .object({
    content: z.string().trim().min(1).max(8_000),
    media_refs: z.array(z.string().trim().min(1).max(500)).max(20),
  })
  .strict();

const ContentSkillLinkSchema = z
  .object({
    skill_id: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/),
    weight: z.number().positive().max(1),
  })
  .strict();

export const ContentQuestionInputSchema = z
  .object({
    source_id: z.string().regex(/^src_[0-9a-f-]{36}$/),
    source_revision: z.number().int().min(1).max(32_767),
    parent_context: ContentParentContextSchema.nullable(),
    subject_code: AssessmentSubjectCodeSchema,
    curriculum_version: z.string().trim().min(1).max(64),
    grade: z.literal(12),
    domain: z.string().trim().min(1).max(160),
    topic: z.string().trim().min(1).max(160),
    skills: z.array(ContentSkillLinkSchema).min(1).max(5),
    cognitive_level: z.enum(["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"]),
    question_type: QuestionTypeSchema,
    difficulty: z.number().int().min(1).max(5),
    stem: z.string().trim().min(1).max(8_000),
    options: z.array(z.string().trim().min(1).max(1_000)).max(6),
    statements: z.array(z.string().trim().min(1).max(1_000)).max(6),
    answer_format: z.string().trim().min(1).max(160),
    estimated_minutes: z.number().int().min(1).max(120),
    media_refs: z.array(z.string().trim().min(1).max(500)).max(20),
    formulas_latex: z.array(z.string().trim().min(1).max(2_000)).max(30),
    explanation_preview: z.string().trim().min(1).max(240),
    conflict_flag: z.boolean(),
    solution: RevealedSolutionSchema,
  })
  .strict()
  .superRefine((question, context) => {
    const skillIds = new Set<string>();
    for (const [index, skill] of question.skills.entries()) {
      if (skillIds.has(skill.skill_id)) {
        context.addIssue({
          code: "custom",
          path: ["skills", index, "skill_id"],
          message: "Mỗi skill chỉ được liên kết một lần.",
        });
      }
      skillIds.add(skill.skill_id);
    }
    const totalWeight = question.skills.reduce((total, skill) => total + skill.weight, 0);
    if (Math.abs(totalWeight - 1) > 0.001) {
      context.addIssue({
        code: "custom",
        path: ["skills"],
        message: "Tổng weight của skill phải bằng 1.",
      });
    }

    if (question.question_type !== question.solution.kind) {
      context.addIssue({
        code: "custom",
        path: ["solution", "kind"],
        message: "Dạng solution phải khớp question_type.",
      });
    }
    if (question.question_type === "MCQ_SINGLE") {
      if (question.options.length < 2) {
        context.addIssue({
          code: "custom",
          path: ["options"],
          message: "MCQ_SINGLE phải có từ 2 đến 6 lựa chọn.",
        });
      }
      if (
        question.solution.kind === "MCQ_SINGLE" &&
        question.solution.correct_option_index >= question.options.length
      ) {
        context.addIssue({
          code: "custom",
          path: ["solution", "correct_option_index"],
          message: "Đáp án MCQ phải trỏ tới một option hiện có.",
        });
      }
    } else if (question.options.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Chỉ MCQ_SINGLE được chứa options.",
      });
    }

    if (question.question_type === "TRUE_FALSE_CLUSTER") {
      if (question.statements.length < 2) {
        context.addIssue({
          code: "custom",
          path: ["statements"],
          message: "TRUE_FALSE_CLUSTER phải có từ 2 đến 6 mệnh đề.",
        });
      }
      if (
        question.solution.kind === "TRUE_FALSE_CLUSTER" &&
        question.solution.statements.length !== question.statements.length
      ) {
        context.addIssue({
          code: "custom",
          path: ["solution", "statements"],
          message: "Đáp án Đúng/Sai phải khớp số mệnh đề.",
        });
      }
    } else if (question.statements.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["statements"],
        message: "Chỉ TRUE_FALSE_CLUSTER được chứa statements.",
      });
    }

    if (
      question.question_type === "SHORT_ANSWER" &&
      question.solution.kind === "SHORT_ANSWER" &&
      question.solution.accepted_answers.length === 0 &&
      question.solution.numeric_answer === null
    ) {
      context.addIssue({
        code: "custom",
        path: ["solution"],
        message: "SHORT_ANSWER cần accepted answer hoặc numeric answer.",
      });
    }
    if (question.question_type === "READING_COMPREHENSION" && !question.parent_context) {
      context.addIssue({
        code: "custom",
        path: ["parent_context"],
        message: "READING_COMPREHENSION phải có parent context.",
      });
    }
  });

export const ContentQuestionRevisionSchema = ContentQuestionInputSchema.safeExtend({
  source: ContentSourceSchema,
  question_revision_id: z.string().regex(/^qrv_[0-9a-f-]{36}$/),
  question_id: z.string().regex(/^que_[0-9a-f-]{36}$/),
  revision: z.number().int().min(1),
  content_hash: z.string().regex(/^[0-9a-f]{64}$/),
  validation_status: z.enum(["DRAFT", "IN_REVIEW", "APPROVED", "REJECTED"]),
  is_current: z.boolean(),
  visibility: z.enum(["PRIVATE", "STUDENT"]),
  created_by: z.string().trim().min(1).max(128),
  reviewer_id: z.string().trim().min(1).max(128).nullable(),
  review_note: z.string().trim().min(1).max(1_000).nullable(),
  submitted_for_review_at: z.iso.datetime().nullable(),
  reviewed_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime(),
});

export const ContentSourceResponseSchema = z.object({ source: ContentSourceSchema }).strict();
export const ContentQuestionResponseSchema = z
  .object({ question: ContentQuestionRevisionSchema })
  .strict();
export const ContentReviewQueueResponseSchema = z
  .object({ items: z.array(ContentQuestionRevisionSchema).max(100) })
  .strict();

export const QuestionIdParamsSchema = z
  .object({ question_id: z.string().regex(/^que_[0-9a-f-]{36}$/) })
  .strict();
export const QuestionRevisionIdParamsSchema = z
  .object({ question_revision_id: z.string().regex(/^qrv_[0-9a-f-]{36}$/) })
  .strict();

export const ContentReviewDecisionRequestSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    note: z.string().trim().min(1).max(1_000),
  })
  .strict();

export const ForbiddenErrorResponseSchema = z.object({
  error: z.literal("FORBIDDEN"),
  message: z.string(),
});
export const ContentSourceConflictErrorResponseSchema = z.object({
  error: z.literal("SOURCE_ALREADY_EXISTS"),
  message: z.string(),
});
export const ContentSourceNotFoundErrorResponseSchema = z.object({
  error: z.literal("SOURCE_NOT_FOUND"),
  message: z.string(),
});
export const ContentQuestionNotFoundErrorResponseSchema = z.object({
  error: z.literal("QUESTION_NOT_FOUND"),
  message: z.string(),
});
export const ContentDuplicateErrorResponseSchema = z.object({
  error: z.literal("DUPLICATE_CONTENT"),
  message: z.string(),
});
export const ContentStateConflictErrorResponseSchema = z.object({
  error: z.literal("CONTENT_STATE_CONFLICT"),
  message: z.string(),
});

export type CreateContentSourceRequest = z.infer<typeof CreateContentSourceRequestSchema>;
export type ContentSource = z.infer<typeof ContentSourceSchema>;
export type ContentQuestionInput = z.infer<typeof ContentQuestionInputSchema>;
export type ContentQuestionRevision = z.infer<typeof ContentQuestionRevisionSchema>;
export type ContentReviewDecisionRequest = z.infer<typeof ContentReviewDecisionRequestSchema>;
