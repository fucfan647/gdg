import { z } from "zod";

export const AssessmentSubjectCodeSchema = z.enum(["MATH", "PHYSICS", "CHEMISTRY"]);
export type AssessmentSubjectCode = z.infer<typeof AssessmentSubjectCodeSchema>;

export const QuestionTypeSchema = z.enum([
  "MCQ_SINGLE",
  "TRUE_FALSE_CLUSTER",
  "SHORT_ANSWER",
  "ESSAY",
  "READING_COMPREHENSION",
]);

export const AssessmentSelectionPolicySchema = z.enum([
  "approved-filtered-v1",
  "mastery-70-20-10-v1",
  "wellness-foundation-80-20-v1",
]);

const AssessmentItemIdSchema = z.string().regex(/^itm_[0-9a-f-]{36}$/);

export const AssessmentIdParamsSchema = z
  .object({
    assessment_id: z.string().regex(/^asm_[0-9a-f-]{36}$/),
  })
  .strict();

export const AssessmentQuestionSchema = z
  .object({
    assessment_item_id: AssessmentItemIdSchema,
    question_id: z.string().regex(/^que_[0-9a-f-]{36}$/),
    source_id: z.string().regex(/^src_[0-9a-f-]{36}$/),
    parent_context: z.string().trim().min(1).max(8_000).nullable(),
    subject_code: AssessmentSubjectCodeSchema,
    subject: z.string().trim().min(1).max(64),
    topic: z.string().trim().min(1).max(160),
    skill_id: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/),
    question_type: QuestionTypeSchema,
    difficulty: z.number().int().min(1).max(5),
    stem: z.string().trim().min(1).max(8_000),
    options: z.array(z.string().trim().min(1).max(1_000)).max(6),
    statements: z.array(z.string().trim().min(1).max(1_000)).max(6),
    answer_format: z.string().trim().min(1).max(160),
    estimated_minutes: z.number().int().min(1).max(120),
    selection_bucket: z.enum(["TARGET", "REVIEW", "EXPLORE", "BACKFILL"]),
    mastery_probability: z.number().min(0.05).max(0.98).nullable(),
    selection_reason: z.string().trim().min(1).max(240),
    source_citation: z.string().trim().min(1).max(500),
    explanation_preview: z.string().trim().min(1).max(240),
    solution_available: z.boolean(),
  })
  .strict()
  .superRefine((question, context) => {
    if (question.question_type === "MCQ_SINGLE" && question.options.length < 2) {
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Câu MCQ_SINGLE phải có từ 2 đến 6 lựa chọn.",
      });
    }
    if (question.question_type !== "MCQ_SINGLE" && question.options.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Chỉ câu MCQ_SINGLE được chứa options.",
      });
    }
    if (question.question_type === "TRUE_FALSE_CLUSTER" && question.statements.length < 2) {
      context.addIssue({
        code: "custom",
        path: ["statements"],
        message: "Câu TRUE_FALSE_CLUSTER phải có từ 2 đến 6 mệnh đề.",
      });
    }
    if (question.question_type !== "TRUE_FALSE_CLUSTER" && question.statements.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["statements"],
        message: "Chỉ câu TRUE_FALSE_CLUSTER được chứa statements.",
      });
    }
  });

export const CreatePracticeAssessmentRequestSchema = z
  .object({
    subject_code: AssessmentSubjectCodeSchema,
    question_count: z.number().int().min(1).max(15).default(5),
    question_types: z.array(QuestionTypeSchema).min(1).max(5).optional(),
    difficulty_min: z.number().int().min(1).max(5).default(1),
    difficulty_max: z.number().int().min(1).max(5).default(5),
  })
  .strict()
  .superRefine((request, context) => {
    if (request.difficulty_min > request.difficulty_max) {
      context.addIssue({
        code: "custom",
        path: ["difficulty_max"],
        message: "difficulty_max phải lớn hơn hoặc bằng difficulty_min.",
      });
    }
    if (request.question_types) {
      const uniqueTypes = new Set(request.question_types);
      if (uniqueTypes.size !== request.question_types.length) {
        context.addIssue({
          code: "custom",
          path: ["question_types"],
          message: "Mỗi dạng câu hỏi chỉ được xuất hiện một lần.",
        });
      }
    }
  });

export const PracticeAssessmentSchema = z
  .object({
    assessment_id: z.string().regex(/^asm_[0-9a-f-]{36}$/),
    student_id: z.string().regex(/^stu_[0-9a-f-]{36}$/),
    status: z.literal("IN_PROGRESS"),
    subject_code: AssessmentSubjectCodeSchema,
    items: z.array(AssessmentQuestionSchema).min(1).max(15),
    created_at: z.iso.datetime(),
  })
  .strict();

export const PracticeAssessmentResponseSchema = z
  .object({
    retrieval_status: z.enum(["OK", "NO_VERIFIED_QUESTION", "WITHHELD_FOR_SAFETY"]),
    selection_policy: AssessmentSelectionPolicySchema,
    assessment: PracticeAssessmentSchema.nullable(),
  })
  .strict()
  .superRefine((response, context) => {
    if (response.retrieval_status === "OK" && !response.assessment) {
      context.addIssue({
        code: "custom",
        path: ["assessment"],
        message: "assessment là bắt buộc khi retrieval_status là OK.",
      });
    }
    if (response.retrieval_status !== "OK" && response.assessment) {
      context.addIssue({
        code: "custom",
        path: ["assessment"],
        message: "assessment phải rỗng khi không có câu hỏi đã duyệt.",
      });
    }
  });

const AssessmentResponseValueSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("MCQ_SINGLE"),
      selected_option_index: z.number().int().min(0).max(5),
    })
    .strict(),
  z
    .object({
      kind: z.literal("TRUE_FALSE_CLUSTER"),
      statements: z.array(z.boolean()).min(2).max(6),
    })
    .strict(),
  z.object({ kind: z.literal("SHORT_ANSWER"), text: z.string().trim().min(1).max(2_000) }).strict(),
  z.object({ kind: z.literal("ESSAY"), text: z.string().trim().min(1).max(20_000) }).strict(),
  z
    .object({
      kind: z.literal("READING_COMPREHENSION"),
      text: z.string().trim().min(1).max(20_000),
    })
    .strict(),
]);

export const SubmitAssessmentRequestSchema = z
  .object({
    submission_id: z.uuid(),
    responses: z
      .array(
        z
          .object({
            assessment_item_id: AssessmentItemIdSchema,
            response: AssessmentResponseValueSchema,
            latency_ms: z.number().int().min(0).max(7_200_000).optional(),
            confidence: z.number().int().min(1).max(5).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(15),
  })
  .strict()
  .superRefine((submission, context) => {
    const itemIds = new Set<string>();
    for (const [index, response] of submission.responses.entries()) {
      if (itemIds.has(response.assessment_item_id)) {
        context.addIssue({
          code: "custom",
          path: ["responses", index, "assessment_item_id"],
          message: "Mỗi câu hỏi chỉ được nộp một câu trả lời.",
        });
      }
      itemIds.add(response.assessment_item_id);
    }
  });

const RubricCriterionSchema = z
  .object({
    criterion: z.string().trim().min(1).max(240),
    max_points: z.number().positive().max(100),
    guidance: z.string().trim().min(1).max(1_000),
  })
  .strict();

export const RevealedSolutionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("MCQ_SINGLE"),
      correct_option_index: z.number().int().min(0).max(5),
      explanation_steps: z.array(z.string().trim().min(1).max(2_000)).max(20),
      common_traps: z.array(z.string().trim().min(1).max(500)).max(10),
    })
    .strict(),
  z
    .object({
      kind: z.literal("TRUE_FALSE_CLUSTER"),
      statements: z.array(z.boolean()).min(2).max(6),
      explanation_steps: z.array(z.string().trim().min(1).max(2_000)).max(20),
      common_traps: z.array(z.string().trim().min(1).max(500)).max(10),
    })
    .strict(),
  z
    .object({
      kind: z.literal("SHORT_ANSWER"),
      accepted_answers: z.array(z.string().trim().min(1).max(500)).max(20),
      numeric_answer: z.number().nullable(),
      numeric_tolerance: z.number().min(0).nullable(),
      explanation_steps: z.array(z.string().trim().min(1).max(2_000)).max(20),
      common_traps: z.array(z.string().trim().min(1).max(500)).max(10),
    })
    .strict(),
  z
    .object({
      kind: z.literal("ESSAY"),
      rubric: z.array(RubricCriterionSchema).min(1).max(20),
      explanation_steps: z.array(z.string().trim().min(1).max(2_000)).max(20),
      common_traps: z.array(z.string().trim().min(1).max(500)).max(10),
    })
    .strict(),
  z
    .object({
      kind: z.literal("READING_COMPREHENSION"),
      rubric: z.array(RubricCriterionSchema).min(1).max(20),
      explanation_steps: z.array(z.string().trim().min(1).max(2_000)).max(20),
      common_traps: z.array(z.string().trim().min(1).max(500)).max(10),
    })
    .strict(),
]);

export const AssessmentAttemptResultSchema = z
  .object({
    attempt_id: z.string().regex(/^att_[0-9a-f-]{36}$/),
    assessment_item_id: AssessmentItemIdSchema,
    question_id: z.string().regex(/^que_[0-9a-f-]{36}$/),
    grading_status: z.enum(["CORRECT", "INCORRECT", "PARTIAL", "PENDING_REVIEW"]),
    score: z.number().min(0).max(1).nullable(),
    max_score: z.literal(1),
    solution: RevealedSolutionSchema,
  })
  .strict()
  .superRefine((attempt, context) => {
    if (attempt.grading_status === "PENDING_REVIEW" && attempt.score !== null) {
      context.addIssue({
        code: "custom",
        path: ["score"],
        message: "Câu chờ duyệt không được có điểm tự động.",
      });
    }
    if (attempt.grading_status !== "PENDING_REVIEW" && attempt.score === null) {
      context.addIssue({
        code: "custom",
        path: ["score"],
        message: "Câu đã chấm phải có điểm.",
      });
    }
  });

export const AssessmentSubmissionResultSchema = z
  .object({
    assessment_id: z.string().regex(/^asm_[0-9a-f-]{36}$/),
    status: z.literal("SUBMITTED"),
    submission_id: z.uuid(),
    auto_score: z.number().min(0).max(15),
    auto_max_score: z.number().int().min(0).max(15),
    pending_review_count: z.number().int().min(0).max(15),
    attempts: z.array(AssessmentAttemptResultSchema).min(1).max(15),
    submitted_at: z.iso.datetime(),
  })
  .strict()
  .superRefine((result, context) => {
    const autoGraded = result.attempts.filter(
      (attempt) => attempt.grading_status !== "PENDING_REVIEW",
    );
    const pendingReviewCount = result.attempts.length - autoGraded.length;
    const autoScore = autoGraded.reduce((total, attempt) => total + (attempt.score ?? 0), 0);
    if (result.auto_max_score !== autoGraded.length || result.auto_score !== autoScore) {
      context.addIssue({
        code: "custom",
        path: ["auto_score"],
        message: "Tổng điểm tự động phải khớp các attempt đã chấm.",
      });
    }
    if (result.pending_review_count !== pendingReviewCount) {
      context.addIssue({
        code: "custom",
        path: ["pending_review_count"],
        message: "Số câu chờ duyệt phải khớp các attempt.",
      });
    }
  });

export const SubmitAssessmentResponseSchema = z
  .object({
    result: AssessmentSubmissionResultSchema,
    replayed: z.boolean(),
  })
  .strict();

export const AssessmentNotFoundErrorResponseSchema = z.object({
  error: z.literal("ASSESSMENT_NOT_FOUND"),
  message: z.string(),
});

export const AssessmentConflictErrorResponseSchema = z.object({
  error: z.literal("ASSESSMENT_ALREADY_SUBMITTED"),
  message: z.string(),
});

export type AssessmentQuestion = z.infer<typeof AssessmentQuestionSchema>;
export type CreatePracticeAssessmentRequest = z.infer<typeof CreatePracticeAssessmentRequestSchema>;
export type PracticeAssessment = z.infer<typeof PracticeAssessmentSchema>;
export type PracticeAssessmentResponse = z.infer<typeof PracticeAssessmentResponseSchema>;
export type SubmitAssessmentRequest = z.infer<typeof SubmitAssessmentRequestSchema>;
export type AssessmentSubmissionResult = z.infer<typeof AssessmentSubmissionResultSchema>;
