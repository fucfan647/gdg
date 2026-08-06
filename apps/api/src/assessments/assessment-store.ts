import { randomUUID } from "node:crypto";

import {
  type AssessmentSubmissionResult,
  AssessmentSubmissionResultSchema,
  type CreatePracticeAssessmentRequest,
  type PracticeAssessmentResponse,
  PracticeAssessmentResponseSchema,
  RevealedSolutionSchema,
  type SubmitAssessmentRequest,
} from "@smart-education/contracts";
import type { Sql } from "postgres";

import { selectAdaptiveCandidates, updateFractionalEloMastery } from "../mastery/mastery-policy.js";

export type SubmitAssessmentOutcome =
  | { kind: "not_found" }
  | { kind: "conflict" }
  | { kind: "invalid"; message: string }
  | { kind: "created" | "replayed"; result: AssessmentSubmissionResult };

export interface AssessmentStore {
  createPractice(
    authUserId: string,
    input: CreatePracticeAssessmentRequest,
    mode?: "STANDARD" | "FOUNDATION_ONLY",
  ): Promise<PracticeAssessmentResponse | null>;
  submit(
    authUserId: string,
    assessmentId: string,
    input: SubmitAssessmentRequest,
  ): Promise<SubmitAssessmentOutcome>;
}

export function createPostgresAssessmentStore(sql: Sql): AssessmentStore {
  return {
    async createPractice(authUserId, input, mode = "STANDARD") {
      return sql.begin(async (transaction) => {
        const [student] = await transaction`
          SELECT id
          FROM students
          WHERE auth_user_id = ${authUserId}
          FOR UPDATE
        `;

        if (!student) {
          return null;
        }

        const questionTypeFilter = input.question_types
          ? transaction`AND question_revisions.question_type = ANY(${input.question_types}::text[])`
          : transaction``;
        const questionCandidates = await transaction`
          SELECT
            question_revisions.id AS question_revision_id,
            question_revisions.question_id,
            question_revisions.source_id,
            question_revisions.subject_code,
            question_revisions.subject_name,
            question_revisions.topic,
            question_revisions.question_type,
            question_revisions.difficulty,
            question_revisions.stem,
            question_revisions.options,
            question_revisions.statements,
            question_revisions.answer_format,
            question_revisions.estimated_minutes,
            question_revisions.explanation_preview,
            question_sources.source_citation,
            question_contexts.content AS parent_context,
            primary_skill.skill_id,
            mastery_states.probability AS mastery_probability,
            mastery_states.uncertainty AS mastery_uncertainty,
            mastery_states.last_seen_at,
            COALESCE(attempt_totals.attempt_count, 0) AS attempt_count
          FROM question_revisions
          JOIN question_sources
            ON question_sources.id = question_revisions.source_id
          JOIN question_solutions
            ON question_solutions.question_revision_id = question_revisions.id
            AND question_solutions.visibility = 'PRIVATE_AFTER_SUBMIT'
          JOIN LATERAL (
            SELECT skill_id
            FROM question_skills
            WHERE question_skills.question_revision_id = question_revisions.id
            ORDER BY weight DESC, skill_id
            LIMIT 1
          ) AS primary_skill ON true
          LEFT JOIN question_contexts
            ON question_contexts.id = question_revisions.parent_context_id
          LEFT JOIN mastery_states
            ON mastery_states.student_id = ${student.id}
            AND mastery_states.skill_id = primary_skill.skill_id
          LEFT JOIN LATERAL (
            SELECT COUNT(*) AS attempt_count
            FROM attempts
            WHERE attempts.student_id = ${student.id}
              AND attempts.question_revision_id = question_revisions.id
          ) AS attempt_totals ON true
          WHERE question_revisions.is_current
            AND question_revisions.validation_status = 'APPROVED'
            AND question_revisions.visibility = 'STUDENT'
            AND NOT question_revisions.conflict_flag
            AND question_revisions.subject_code = ${input.subject_code}
            AND question_revisions.difficulty BETWEEN ${input.difficulty_min} AND ${input.difficulty_max}
            ${questionTypeFilter}
          ORDER BY question_revisions.question_id
        `;

        if (questionCandidates.length === 0) {
          return PracticeAssessmentResponseSchema.parse({
            retrieval_status: "NO_VERIFIED_QUESTION",
            selection_policy:
              mode === "FOUNDATION_ONLY" ? "wellness-foundation-80-20-v1" : "mastery-70-20-10-v1",
            assessment: null,
          });
        }

        const questions = selectAdaptiveCandidates(
          questionCandidates.map((question) => ({
            questionRevisionId: question.question_revision_id as string,
            questionId: question.question_id as string,
            sourceId: question.source_id as string,
            parentContext: question.parent_context as string | null,
            subjectCode: question.subject_code as string,
            subjectName: question.subject_name as string,
            topic: question.topic as string,
            questionType: question.question_type as string,
            difficulty: Number(question.difficulty),
            skillId: question.skill_id as string,
            stem: question.stem as string,
            options: question.options as string[],
            statements: question.statements as string[],
            answerFormat: question.answer_format as string,
            estimatedMinutes: Number(question.estimated_minutes),
            sourceCitation: question.source_citation as string,
            explanationPreview: question.explanation_preview as string,
            attemptCount: Number(question.attempt_count),
            masteryProbability:
              question.mastery_probability === null ? null : Number(question.mastery_probability),
            masteryUncertainty:
              question.mastery_uncertainty === null ? null : Number(question.mastery_uncertainty),
            lastSeenAt: question.last_seen_at
              ? new Date(question.last_seen_at).toISOString()
              : null,
          })),
          input.question_count,
          mode,
        );

        const assessmentId = `asm_${randomUUID()}`;
        const createdAt = new Date().toISOString();
        const items = questions.map((question, index) => {
          const masteryPercent =
            question.masteryProbability === null
              ? null
              : Math.round(question.masteryProbability * 100);
          let selectionReason: string;
          if (question.selectionBucket === "TARGET") {
            selectionReason = `${mode === "FOUNDATION_ONLY" ? "FOUNDATION 80%" : "TARGET 70%"}: skill ${question.skillId} đang ở mastery ${masteryPercent}%; ưu tiên củng cố bằng câu độ khó ${question.difficulty}.`;
          } else if (question.selectionBucket === "REVIEW") {
            selectionReason = `REVIEW 20%: ôn giãn cách skill ${question.skillId} đang ở mastery ${masteryPercent}%; ưu tiên evidence cũ hơn.`;
          } else if (question.selectionBucket === "EXPLORE") {
            selectionReason = `EXPLORE 10%: skill ${question.skillId} chưa có evidence; dùng câu độ khó ${question.difficulty} để thăm dò.`;
          } else {
            selectionReason = `BACKFILL: quota thích ứng thiếu ứng viên; chọn câu APPROVED ít được làm hơn trong bộ lọc độ khó.`;
          }

          return {
            assessment_item_id: `itm_${randomUUID()}`,
            question_revision_id: question.questionRevisionId,
            question_id: question.questionId,
            source_id: question.sourceId,
            parent_context: question.parentContext,
            subject_code: question.subjectCode,
            subject: question.subjectName,
            topic: question.topic,
            skill_id: question.skillId,
            question_type: question.questionType,
            difficulty: question.difficulty,
            stem: question.stem,
            options: question.options,
            statements: question.statements,
            answer_format: question.answerFormat,
            estimated_minutes: question.estimatedMinutes,
            selection_bucket: question.selectionBucket,
            mastery_probability: question.masteryProbability,
            selection_reason: selectionReason,
            source_citation: question.sourceCitation,
            explanation_preview: question.explanationPreview,
            solution_available: true,
            position: index + 1,
          };
        });

        await transaction`
          INSERT INTO assessments (
            id,
            student_id,
            status,
            subject_code,
            selection_policy,
            created_at
          ) VALUES (
            ${assessmentId},
            ${student.id},
            'IN_PROGRESS',
            ${input.subject_code},
            ${mode === "FOUNDATION_ONLY" ? "wellness-foundation-80-20-v1" : "mastery-70-20-10-v1"},
            ${createdAt}
          )
        `;

        for (const item of items) {
          await transaction`
            INSERT INTO assessment_items (
              id,
              assessment_id,
              question_revision_id,
              position,
              selection_bucket,
              mastery_probability_snapshot,
              selection_reason
            ) VALUES (
              ${item.assessment_item_id},
              ${assessmentId},
              ${item.question_revision_id},
              ${item.position},
              ${item.selection_bucket},
              ${item.mastery_probability},
              ${item.selection_reason}
            )
          `;
        }

        await transaction`
          INSERT INTO audit_events (
            id,
            event_type,
            actor_user_id,
            resource_type,
            resource_id,
            occurred_at
          ) VALUES (
            ${`aud_${randomUUID()}`},
            'assessment.created',
            ${authUserId},
            'assessment',
            ${assessmentId},
            ${createdAt}
          )
        `;

        return PracticeAssessmentResponseSchema.parse({
          retrieval_status: "OK",
          selection_policy:
            mode === "FOUNDATION_ONLY" ? "wellness-foundation-80-20-v1" : "mastery-70-20-10-v1",
          assessment: {
            assessment_id: assessmentId,
            student_id: student.id,
            status: "IN_PROGRESS",
            subject_code: input.subject_code,
            items: items.map(({ question_revision_id, position, ...item }) => item),
            created_at: createdAt,
          },
        });
      });
    },

    async submit(authUserId, assessmentId, input) {
      return sql.begin(async (transaction) => {
        const [assessment] = await transaction`
          SELECT
            assessments.id,
            assessments.student_id,
            assessments.status,
            assessments.submission_id,
            assessments.submitted_at
          FROM assessments
          JOIN students ON students.id = assessments.student_id
          WHERE assessments.id = ${assessmentId}
            AND students.auth_user_id = ${authUserId}
          FOR UPDATE OF assessments
        `;

        if (!assessment) {
          return { kind: "not_found" } as const;
        }

        const readSubmissionResult = async () => {
          const attempts = await transaction`
            SELECT
              attempts.id,
              attempts.assessment_item_id,
              question_revisions.question_id,
              attempts.grading_status,
              attempts.score,
              attempts.solution_snapshot
            FROM attempts
            JOIN question_revisions
              ON question_revisions.id = attempts.question_revision_id
            JOIN assessment_items
              ON assessment_items.id = attempts.assessment_item_id
            WHERE attempts.assessment_id = ${assessmentId}
            ORDER BY assessment_items.position
          `;
          const parsedAttempts = attempts.map((attempt) => ({
            attempt_id: attempt.id,
            assessment_item_id: attempt.assessment_item_id,
            question_id: attempt.question_id,
            grading_status: attempt.grading_status,
            score: attempt.score === null ? null : Number(attempt.score),
            max_score: 1,
            solution: attempt.solution_snapshot,
          }));
          const autoGraded = parsedAttempts.filter(
            (attempt) => attempt.grading_status !== "PENDING_REVIEW",
          );

          return AssessmentSubmissionResultSchema.parse({
            assessment_id: assessmentId,
            status: "SUBMITTED",
            submission_id: String(assessment.submission_id ?? input.submission_id),
            auto_score: autoGraded.reduce(
              (total, attempt) => total + (attempt.score === null ? 0 : attempt.score),
              0,
            ),
            auto_max_score: autoGraded.length,
            pending_review_count: parsedAttempts.length - autoGraded.length,
            attempts: parsedAttempts,
            submitted_at: new Date(assessment.submitted_at ?? Date.now()).toISOString(),
          });
        };

        if (assessment.status === "SUBMITTED") {
          if (String(assessment.submission_id) !== input.submission_id) {
            return { kind: "conflict" } as const;
          }
          return { kind: "replayed", result: await readSubmissionResult() } as const;
        }

        const items = await transaction`
          SELECT
            assessment_items.id AS assessment_item_id,
            assessment_items.question_revision_id,
            question_revisions.question_id,
            question_revisions.question_type,
            question_revisions.options,
            question_revisions.statements,
            question_solutions.answer_private,
            question_solutions.numeric_tolerance,
            question_solutions.rubric,
            question_solutions.explanation_steps,
            question_solutions.common_traps
          FROM assessment_items
          JOIN question_revisions
            ON question_revisions.id = assessment_items.question_revision_id
          JOIN question_solutions
            ON question_solutions.question_revision_id = question_revisions.id
          WHERE assessment_items.assessment_id = ${assessmentId}
          ORDER BY assessment_items.position
        `;
        const responsesByItemId = new Map(
          input.responses.map((response) => [response.assessment_item_id, response]),
        );

        if (items.length !== input.responses.length) {
          return {
            kind: "invalid",
            message: "Phải gửi đúng một câu trả lời cho mọi câu trong bài đánh giá.",
          } as const;
        }

        const gradedAttempts = [];
        for (const item of items) {
          const submittedResponse = responsesByItemId.get(item.assessment_item_id as string);
          if (!submittedResponse || submittedResponse.response.kind !== item.question_type) {
            return {
              kind: "invalid",
              message: "Dạng câu trả lời không khớp câu hỏi trong bài đánh giá.",
            } as const;
          }

          let score: number | null = null;
          let gradingStatus: "CORRECT" | "INCORRECT" | "PARTIAL" | "PENDING_REVIEW" =
            "PENDING_REVIEW";
          let solution: ReturnType<typeof RevealedSolutionSchema.parse> | null = null;

          if (
            item.question_type === "MCQ_SINGLE" &&
            submittedResponse.response.kind === "MCQ_SINGLE"
          ) {
            solution = RevealedSolutionSchema.parse({
              kind: "MCQ_SINGLE",
              correct_option_index: item.answer_private.correct_option_index,
              explanation_steps: item.explanation_steps,
              common_traps: item.common_traps,
            });
            score =
              submittedResponse.response.selected_option_index ===
              item.answer_private.correct_option_index
                ? 1
                : 0;
            gradingStatus = score === 1 ? "CORRECT" : "INCORRECT";
          } else if (
            item.question_type === "TRUE_FALSE_CLUSTER" &&
            submittedResponse.response.kind === "TRUE_FALSE_CLUSTER"
          ) {
            const correctStatements = item.answer_private.statements as boolean[];
            if (submittedResponse.response.statements.length !== correctStatements.length) {
              return {
                kind: "invalid",
                message: "Số câu trả lời Đúng/Sai không khớp số mệnh đề.",
              } as const;
            }
            solution = RevealedSolutionSchema.parse({
              kind: "TRUE_FALSE_CLUSTER",
              statements: correctStatements,
              explanation_steps: item.explanation_steps,
              common_traps: item.common_traps,
            });
            const correctCount = submittedResponse.response.statements.filter(
              (answer, index) => answer === correctStatements[index],
            ).length;
            score = Math.round((correctCount / correctStatements.length) * 100_000) / 100_000;
            gradingStatus = score === 1 ? "CORRECT" : score === 0 ? "INCORRECT" : "PARTIAL";
          } else if (
            item.question_type === "SHORT_ANSWER" &&
            submittedResponse.response.kind === "SHORT_ANSWER"
          ) {
            solution = RevealedSolutionSchema.parse({
              kind: "SHORT_ANSWER",
              accepted_answers: item.answer_private.accepted_answers,
              numeric_answer: item.answer_private.numeric_answer,
              numeric_tolerance:
                item.numeric_tolerance === null ? null : Number(item.numeric_tolerance),
              explanation_steps: item.explanation_steps,
              common_traps: item.common_traps,
            });
            const normalizedAnswer = submittedResponse.response.text
              .trim()
              .replace(/\s+/g, " ")
              .toLocaleLowerCase("vi");
            const acceptedAnswers = (item.answer_private.accepted_answers as string[]).map(
              (answer) => answer.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi"),
            );
            const numericAnswer = item.answer_private.numeric_answer as number | null;
            const submittedNumber = /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(normalizedAnswer)
              ? Number(normalizedAnswer.replace(",", "."))
              : null;
            const numericMatch =
              numericAnswer !== null &&
              submittedNumber !== null &&
              Math.abs(submittedNumber - numericAnswer) <= Number(item.numeric_tolerance ?? 0);
            score = acceptedAnswers.includes(normalizedAnswer) || numericMatch ? 1 : 0;
            gradingStatus = score === 1 ? "CORRECT" : "INCORRECT";
          } else if (
            item.question_type === "ESSAY" &&
            submittedResponse.response.kind === "ESSAY"
          ) {
            solution = RevealedSolutionSchema.parse({
              kind: "ESSAY",
              rubric: item.rubric,
              explanation_steps: item.explanation_steps,
              common_traps: item.common_traps,
            });
          } else if (
            item.question_type === "READING_COMPREHENSION" &&
            submittedResponse.response.kind === "READING_COMPREHENSION"
          ) {
            solution = RevealedSolutionSchema.parse({
              kind: "READING_COMPREHENSION",
              rubric: item.rubric,
              explanation_steps: item.explanation_steps,
              common_traps: item.common_traps,
            });
          }

          if (!solution) {
            throw new Error("Approved question has an unsupported question type.");
          }

          gradedAttempts.push({
            attempt_id: `att_${randomUUID()}`,
            assessment_item_id: item.assessment_item_id as string,
            question_revision_id: item.question_revision_id as string,
            response: submittedResponse,
            grading_status: gradingStatus,
            score,
            solution,
          });
        }

        const submittedAt = new Date().toISOString();
        for (const attempt of gradedAttempts) {
          await transaction`
            INSERT INTO attempts (
              id,
              assessment_id,
              assessment_item_id,
              student_id,
              question_revision_id,
              response_json,
              grading_status,
              score,
              max_score,
              solution_snapshot,
              latency_ms,
              confidence,
              created_at
            ) VALUES (
              ${attempt.attempt_id},
              ${assessmentId},
              ${attempt.assessment_item_id},
              ${assessment.student_id},
              ${attempt.question_revision_id},
              ${transaction.json(attempt.response.response)},
              ${attempt.grading_status},
              ${attempt.score},
              1,
              ${transaction.json(attempt.solution)},
              ${attempt.response.latency_ms ?? null},
              ${attempt.response.confidence ?? null},
              ${submittedAt}
            )
          `;
          await transaction`
            INSERT INTO learning_events (
              id,
              event_name,
              student_id,
              assessment_id,
              attempt_id,
              payload,
              occurred_at
            ) VALUES (
              ${`evt_${randomUUID()}`},
              'learning.attempted',
              ${assessment.student_id},
              ${assessmentId},
              ${attempt.attempt_id},
              ${transaction.json({
                question_revision_id: attempt.question_revision_id,
                grading_status: attempt.grading_status,
                score: attempt.score,
              })},
              ${submittedAt}
            )
          `;

          if (attempt.score !== null) {
            const skillLinks = await transaction`
              SELECT
                question_skills.skill_id,
                question_skills.weight,
                question_revisions.subject_code
              FROM question_skills
              JOIN question_revisions
                ON question_revisions.id = question_skills.question_revision_id
              WHERE question_skills.question_revision_id = ${attempt.question_revision_id}
              ORDER BY question_skills.skill_id
            `;
            for (const skill of skillLinks) {
              await transaction`
                SELECT pg_advisory_xact_lock(
                  hashtextextended(${`${assessment.student_id}:${skill.skill_id}`}, 0)
                )
              `;
              const [currentMastery] = await transaction`
                SELECT probability, uncertainty, evidence_count
                FROM mastery_states
                WHERE student_id = ${assessment.student_id}
                  AND skill_id = ${skill.skill_id}
                FOR UPDATE
              `;
              const update = updateFractionalEloMastery(
                currentMastery
                  ? {
                      probability: Number(currentMastery.probability),
                      uncertainty: Number(currentMastery.uncertainty),
                      evidenceCount: Number(currentMastery.evidence_count),
                    }
                  : null,
                attempt.score,
                Number(skill.weight),
              );

              await transaction`
                INSERT INTO mastery_states (
                  student_id,
                  skill_id,
                  subject_code,
                  probability,
                  uncertainty,
                  evidence_count,
                  error_tags,
                  last_seen_at,
                  model_version,
                  updated_at
                ) VALUES (
                  ${assessment.student_id},
                  ${skill.skill_id},
                  ${skill.subject_code},
                  ${update.probability},
                  ${update.uncertainty},
                  ${update.evidenceCount},
                  ${transaction.json([])},
                  ${submittedAt},
                  'elo-fractional-v1',
                  ${submittedAt}
                )
                ON CONFLICT (student_id, skill_id) DO UPDATE SET
                  subject_code = EXCLUDED.subject_code,
                  probability = EXCLUDED.probability,
                  uncertainty = EXCLUDED.uncertainty,
                  evidence_count = EXCLUDED.evidence_count,
                  last_seen_at = EXCLUDED.last_seen_at,
                  model_version = EXCLUDED.model_version,
                  updated_at = EXCLUDED.updated_at
              `;
              await transaction`
                INSERT INTO mastery_events (
                  id,
                  event_name,
                  student_id,
                  skill_id,
                  attempt_id,
                  previous_probability,
                  new_probability,
                  evidence_score,
                  payload,
                  model_version,
                  occurred_at
                ) VALUES (
                  ${`mst_${randomUUID()}`},
                  'mastery.updated',
                  ${assessment.student_id},
                  ${skill.skill_id},
                  ${attempt.attempt_id},
                  ${update.previousProbability},
                  ${update.probability},
                  ${attempt.score},
                  ${transaction.json({
                    assessment_id: assessmentId,
                    question_revision_id: attempt.question_revision_id,
                    skill_weight: Number(skill.weight),
                  })},
                  'elo-fractional-v1',
                  ${submittedAt}
                )
              `;
            }
          }
        }

        await transaction`
          UPDATE assessments
          SET
            status = 'SUBMITTED',
            submission_id = ${input.submission_id},
            submitted_at = ${submittedAt}
          WHERE id = ${assessmentId}
        `;
        await transaction`
          INSERT INTO audit_events (
            id,
            event_type,
            actor_user_id,
            resource_type,
            resource_id,
            occurred_at
          ) VALUES (
            ${`aud_${randomUUID()}`},
            'assessment.submitted',
            ${authUserId},
            'assessment',
            ${assessmentId},
            ${submittedAt}
          )
        `;

        assessment.submission_id = input.submission_id;
        assessment.submitted_at = submittedAt;
        return { kind: "created", result: await readSubmissionResult() } as const;
      });
    },
  };
}
