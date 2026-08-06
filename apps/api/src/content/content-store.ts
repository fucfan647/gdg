import { createHash, randomUUID } from "node:crypto";

import {
  type ContentQuestionInput,
  type ContentQuestionRevision,
  ContentQuestionRevisionSchema,
  type ContentReviewDecisionRequest,
  type ContentSource,
  ContentSourceSchema,
  type CreateContentSourceRequest,
  RevealedSolutionSchema,
} from "@smart-education/contracts";
import type { Row, Sql } from "postgres";

export type CreateContentSourceOutcome =
  | { kind: "created"; source: ContentSource }
  | { kind: "conflict" };

export type CreateContentQuestionOutcome =
  | { kind: "created"; question: ContentQuestionRevision }
  | { kind: "source_not_found" }
  | { kind: "question_not_found" }
  | { kind: "duplicate" }
  | { kind: "state_conflict" };

export type UpdateContentQuestionOutcome =
  | { kind: "updated"; question: ContentQuestionRevision }
  | { kind: "question_not_found" }
  | { kind: "state_conflict" };

export interface ContentStore {
  createSource(
    reviewerId: string,
    input: CreateContentSourceRequest,
  ): Promise<CreateContentSourceOutcome>;
  createQuestion(
    reviewerId: string,
    input: ContentQuestionInput,
  ): Promise<CreateContentQuestionOutcome>;
  createRevision(
    reviewerId: string,
    questionId: string,
    input: ContentQuestionInput,
  ): Promise<CreateContentQuestionOutcome>;
  submitForReview(
    reviewerId: string,
    questionRevisionId: string,
  ): Promise<UpdateContentQuestionOutcome>;
  listReviewQueue(): Promise<ContentQuestionRevision[]>;
  review(
    reviewerId: string,
    questionRevisionId: string,
    input: ContentReviewDecisionRequest,
  ): Promise<UpdateContentQuestionOutcome>;
}

function mapQuestionRevision(row: Row): ContentQuestionRevision {
  let solution: ReturnType<typeof RevealedSolutionSchema.parse>;
  if (row.question_type === "MCQ_SINGLE") {
    solution = RevealedSolutionSchema.parse({
      kind: "MCQ_SINGLE",
      correct_option_index: row.answer_private.correct_option_index,
      explanation_steps: row.explanation_steps,
      common_traps: row.common_traps,
    });
  } else if (row.question_type === "TRUE_FALSE_CLUSTER") {
    solution = RevealedSolutionSchema.parse({
      kind: "TRUE_FALSE_CLUSTER",
      statements: row.answer_private.statements,
      explanation_steps: row.explanation_steps,
      common_traps: row.common_traps,
    });
  } else if (row.question_type === "SHORT_ANSWER") {
    solution = RevealedSolutionSchema.parse({
      kind: "SHORT_ANSWER",
      accepted_answers: row.answer_private.accepted_answers,
      numeric_answer: row.answer_private.numeric_answer,
      numeric_tolerance: row.numeric_tolerance === null ? null : Number(row.numeric_tolerance),
      explanation_steps: row.explanation_steps,
      common_traps: row.common_traps,
    });
  } else if (row.question_type === "ESSAY") {
    solution = RevealedSolutionSchema.parse({
      kind: "ESSAY",
      rubric: row.rubric,
      explanation_steps: row.explanation_steps,
      common_traps: row.common_traps,
    });
  } else {
    solution = RevealedSolutionSchema.parse({
      kind: "READING_COMPREHENSION",
      rubric: row.rubric,
      explanation_steps: row.explanation_steps,
      common_traps: row.common_traps,
    });
  }

  return ContentQuestionRevisionSchema.parse({
    question_revision_id: row.id,
    question_id: row.question_id,
    revision: Number(row.revision),
    content_hash: row.content_hash,
    source: {
      source_id: row.source_id,
      publisher: row.source_publisher,
      source_url: row.source_url,
      source_year: row.source_year === null ? null : Number(row.source_year),
      source_citation: row.source_citation,
      license_status: row.license_status,
      checksum: row.source_checksum,
      created_by: row.source_created_by,
      created_at: new Date(row.source_created_at).toISOString(),
    },
    source_id: row.source_id,
    source_revision: Number(row.source_revision),
    parent_context: row.parent_context_content
      ? { content: row.parent_context_content, media_refs: row.parent_context_media_refs }
      : null,
    subject_code: row.subject_code,
    curriculum_version: row.curriculum_version,
    grade: Number(row.grade),
    domain: row.domain,
    topic: row.topic,
    skills: row.skills.map((skill: Record<string, unknown>) => ({
      skill_id: skill.skill_id,
      weight: Number(skill.weight),
    })),
    cognitive_level: row.cognitive_level,
    question_type: row.question_type,
    difficulty: Number(row.difficulty),
    stem: row.stem,
    options: row.options,
    statements: row.statements,
    answer_format: row.answer_format,
    estimated_minutes: Number(row.estimated_minutes),
    media_refs: row.media_refs,
    formulas_latex: row.formulas_latex,
    explanation_preview: row.explanation_preview,
    conflict_flag: row.conflict_flag,
    solution,
    validation_status: row.validation_status,
    is_current: row.is_current,
    visibility: row.visibility,
    created_by: row.created_by,
    reviewer_id: row.reviewer_id,
    review_note: row.review_note,
    submitted_for_review_at: row.submitted_for_review_at
      ? new Date(row.submitted_for_review_at).toISOString()
      : null,
    reviewed_at: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    created_at: new Date(row.created_at).toISOString(),
  });
}

export function createPostgresContentStore(sql: Sql): ContentStore {
  const readQuestionRevision = async (questionRevisionId: string) => {
    const [row] = await sql`
      SELECT
        question_revisions.*,
        question_sources.publisher AS source_publisher,
        question_sources.source_url,
        question_sources.source_year,
        question_sources.source_citation,
        question_sources.license_status,
        question_sources.checksum AS source_checksum,
        question_sources.created_by AS source_created_by,
        question_sources.created_at AS source_created_at,
        question_contexts.content AS parent_context_content,
        question_contexts.media_refs AS parent_context_media_refs,
        question_solutions.answer_private,
        question_solutions.numeric_tolerance,
        question_solutions.rubric,
        question_solutions.explanation_steps,
        question_solutions.common_traps,
        skill_links.skills
      FROM question_revisions
      JOIN question_sources
        ON question_sources.id = question_revisions.source_id
      LEFT JOIN question_contexts
        ON question_contexts.id = question_revisions.parent_context_id
      JOIN question_solutions
        ON question_solutions.question_revision_id = question_revisions.id
      JOIN LATERAL (
        SELECT jsonb_agg(
          jsonb_build_object(
            'skill_id', question_skills.skill_id,
            'weight', question_skills.weight
          )
          ORDER BY question_skills.weight DESC, question_skills.skill_id
        ) AS skills
        FROM question_skills
        WHERE question_skills.question_revision_id = question_revisions.id
      ) AS skill_links ON true
      WHERE question_revisions.id = ${questionRevisionId}
    `;
    if (!row) {
      throw new Error("Question revision disappeared after a committed content operation.");
    }
    return mapQuestionRevision(row);
  };

  const createQuestionRevision = async (
    reviewerId: string,
    questionId: string | null,
    input: ContentQuestionInput,
  ): Promise<CreateContentQuestionOutcome> => {
    const contentHash = createHash("sha256")
      .update(
        JSON.stringify({
          question_type: input.question_type,
          stem: input.stem,
          options: input.options,
          statements: input.statements,
          parent_context: input.parent_context,
          media_refs: input.media_refs,
          formulas_latex: input.formulas_latex,
        }),
      )
      .digest("hex");
    const stableQuestionId = questionId ?? `que_${randomUUID()}`;
    const outcome = await sql.begin(async (transaction) => {
      const [source] = await transaction`
        SELECT id
        FROM question_sources
        WHERE id = ${input.source_id}
      `;
      if (!source) {
        return { kind: "source_not_found" } as const;
      }

      let revision = 1;
      if (questionId) {
        const revisions = await transaction`
          SELECT revision, validation_status
          FROM question_revisions
          WHERE question_id = ${questionId}
          ORDER BY revision DESC
          FOR UPDATE
        `;
        if (revisions.length === 0) {
          return { kind: "question_not_found" } as const;
        }
        if (
          revisions.some((existing) => ["DRAFT", "IN_REVIEW"].includes(existing.validation_status))
        ) {
          return { kind: "state_conflict" } as const;
        }
        revision = Number(revisions[0]?.revision) + 1;
      }

      await transaction`SELECT pg_advisory_xact_lock(hashtextextended(${contentHash}, 0))`;
      const [duplicate] = await transaction`
        SELECT question_id
        FROM question_revisions
        WHERE content_hash = ${contentHash}
          AND question_id <> ${stableQuestionId}
        LIMIT 1
      `;
      if (duplicate) {
        return { kind: "duplicate" } as const;
      }

      const questionRevisionId = `qrv_${randomUUID()}`;
      const parentContextId = input.parent_context ? `ctx_${randomUUID()}` : null;
      const createdAt = new Date().toISOString();
      const subjectName = {
        MATH: "Toán",
        PHYSICS: "Vật lý",
        CHEMISTRY: "Hóa học",
      }[input.subject_code];

      if (input.parent_context && parentContextId) {
        await transaction`
          INSERT INTO question_contexts (id, source_id, content, media_refs, created_at)
          VALUES (
            ${parentContextId},
            ${input.source_id},
            ${input.parent_context.content},
            ${transaction.json(input.parent_context.media_refs)},
            ${createdAt}
          )
        `;
      }

      await transaction`
        INSERT INTO question_revisions (
          id,
          question_id,
          revision,
          is_current,
          source_id,
          source_revision,
          parent_context_id,
          content_hash,
          subject_code,
          subject_name,
          curriculum_version,
          grade,
          domain,
          topic,
          cognitive_level,
          question_type,
          difficulty,
          stem,
          options,
          statements,
          answer_format,
          estimated_minutes,
          media_refs,
          formulas_latex,
          explanation_preview,
          validation_status,
          reviewer_id,
          conflict_flag,
          visibility,
          created_by,
          created_at
        ) VALUES (
          ${questionRevisionId},
          ${stableQuestionId},
          ${revision},
          false,
          ${input.source_id},
          ${input.source_revision},
          ${parentContextId},
          ${contentHash},
          ${input.subject_code},
          ${subjectName},
          ${input.curriculum_version},
          ${input.grade},
          ${input.domain},
          ${input.topic},
          ${input.cognitive_level},
          ${input.question_type},
          ${input.difficulty},
          ${input.stem},
          ${transaction.json(input.options)},
          ${transaction.json(input.statements)},
          ${input.answer_format},
          ${input.estimated_minutes},
          ${transaction.json(input.media_refs)},
          ${transaction.json(input.formulas_latex)},
          ${input.explanation_preview},
          'DRAFT',
          null,
          ${input.conflict_flag},
          'PRIVATE',
          ${reviewerId},
          ${createdAt}
        )
      `;

      for (const skill of input.skills) {
        await transaction`
          INSERT INTO question_skills (question_revision_id, skill_id, weight)
          VALUES (${questionRevisionId}, ${skill.skill_id}, ${skill.weight})
        `;
      }

      let answerPrivate:
        | { correct_option_index: number }
        | { statements: boolean[] }
        | { accepted_answers: string[]; numeric_answer: number | null }
        | Record<string, never>;
      let numericTolerance: number | null = null;
      let rubric: Array<{ criterion: string; max_points: number; guidance: string }> = [];
      if (input.solution.kind === "MCQ_SINGLE") {
        answerPrivate = { correct_option_index: input.solution.correct_option_index };
      } else if (input.solution.kind === "TRUE_FALSE_CLUSTER") {
        answerPrivate = { statements: input.solution.statements };
      } else if (input.solution.kind === "SHORT_ANSWER") {
        answerPrivate = {
          accepted_answers: input.solution.accepted_answers,
          numeric_answer: input.solution.numeric_answer,
        };
        numericTolerance = input.solution.numeric_tolerance;
      } else {
        answerPrivate = {};
        rubric = input.solution.rubric;
      }

      await transaction`
        INSERT INTO question_solutions (
          question_revision_id,
          answer_private,
          numeric_tolerance,
          rubric,
          explanation_steps,
          common_traps,
          visibility
        ) VALUES (
          ${questionRevisionId},
          ${transaction.json(answerPrivate)},
          ${numericTolerance},
          ${transaction.json(rubric)},
          ${transaction.json(input.solution.explanation_steps)},
          ${transaction.json(input.solution.common_traps)},
          'PRIVATE_AFTER_SUBMIT'
        )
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
          'content.draft_created',
          ${reviewerId},
          'question_revision',
          ${questionRevisionId},
          ${createdAt}
        )
      `;

      return { kind: "created", questionRevisionId } as const;
    });

    if (outcome.kind !== "created") {
      return outcome;
    }
    return {
      kind: "created",
      question: await readQuestionRevision(outcome.questionRevisionId),
    };
  };

  return {
    async createSource(reviewerId, input) {
      const sourceId = `src_${randomUUID()}`;
      const createdAt = new Date().toISOString();
      const created = await sql.begin(async (transaction) => {
        const inserted = await transaction`
          INSERT INTO question_sources (
            id,
            publisher,
            source_url,
            source_year,
            source_citation,
            license_status,
            checksum,
            created_by,
            created_at
          ) VALUES (
            ${sourceId},
            ${input.publisher},
            ${input.source_url},
            ${input.source_year},
            ${input.source_citation},
            ${input.license_status},
            ${input.checksum},
            ${reviewerId},
            ${createdAt}
          )
          ON CONFLICT (checksum) DO NOTHING
          RETURNING id
        `;
        if (inserted.length === 0) {
          return false;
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
            'content.source_created',
            ${reviewerId},
            'question_source',
            ${sourceId},
            ${createdAt}
          )
        `;
        return true;
      });
      if (!created) {
        return { kind: "conflict" };
      }

      return {
        kind: "created",
        source: ContentSourceSchema.parse({
          ...input,
          source_id: sourceId,
          created_by: reviewerId,
          created_at: createdAt,
        }),
      };
    },

    async createQuestion(reviewerId, input) {
      return createQuestionRevision(reviewerId, null, input);
    },

    async createRevision(reviewerId, questionId, input) {
      return createQuestionRevision(reviewerId, questionId, input);
    },

    async submitForReview(reviewerId, questionRevisionId) {
      const outcome = await sql.begin(async (transaction) => {
        const [question] = await transaction`
          SELECT validation_status, conflict_flag
          FROM question_revisions
          WHERE id = ${questionRevisionId}
          FOR UPDATE
        `;
        if (!question) {
          return { kind: "question_not_found" } as const;
        }
        if (question.validation_status !== "DRAFT" || question.conflict_flag) {
          return { kind: "state_conflict" } as const;
        }

        const submittedAt = new Date().toISOString();
        await transaction`
          UPDATE question_revisions
          SET
            validation_status = 'IN_REVIEW',
            submitted_for_review_at = ${submittedAt}
          WHERE id = ${questionRevisionId}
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
            'content.review_submitted',
            ${reviewerId},
            'question_revision',
            ${questionRevisionId},
            ${submittedAt}
          )
        `;
        return { kind: "updated" } as const;
      });

      if (outcome.kind !== "updated") {
        return outcome;
      }
      return { kind: "updated", question: await readQuestionRevision(questionRevisionId) };
    },

    async listReviewQueue() {
      const rows = await sql`
        SELECT
          question_revisions.*,
          question_sources.publisher AS source_publisher,
          question_sources.source_url,
          question_sources.source_year,
          question_sources.source_citation,
          question_sources.license_status,
          question_sources.checksum AS source_checksum,
          question_sources.created_by AS source_created_by,
          question_sources.created_at AS source_created_at,
          question_contexts.content AS parent_context_content,
          question_contexts.media_refs AS parent_context_media_refs,
          question_solutions.answer_private,
          question_solutions.numeric_tolerance,
          question_solutions.rubric,
          question_solutions.explanation_steps,
          question_solutions.common_traps,
          skill_links.skills
        FROM question_revisions
        JOIN question_sources
          ON question_sources.id = question_revisions.source_id
        LEFT JOIN question_contexts
          ON question_contexts.id = question_revisions.parent_context_id
        JOIN question_solutions
          ON question_solutions.question_revision_id = question_revisions.id
        JOIN LATERAL (
          SELECT jsonb_agg(
            jsonb_build_object(
              'skill_id', question_skills.skill_id,
              'weight', question_skills.weight
            )
            ORDER BY question_skills.weight DESC, question_skills.skill_id
          ) AS skills
          FROM question_skills
          WHERE question_skills.question_revision_id = question_revisions.id
        ) AS skill_links ON true
        WHERE question_revisions.validation_status = 'IN_REVIEW'
        ORDER BY question_revisions.submitted_for_review_at, question_revisions.created_at
        LIMIT 100
      `;
      return rows.map(mapQuestionRevision);
    },

    async review(reviewerId, questionRevisionId, input) {
      const outcome = await sql.begin(async (transaction) => {
        const [question] = await transaction`
          SELECT question_id, revision, validation_status, conflict_flag
          FROM question_revisions
          WHERE id = ${questionRevisionId}
          FOR UPDATE
        `;
        if (!question) {
          return { kind: "question_not_found" } as const;
        }
        if (question.validation_status !== "IN_REVIEW" || question.conflict_flag) {
          return { kind: "state_conflict" } as const;
        }

        const reviewedAt = new Date().toISOString();
        if (input.decision === "APPROVE") {
          await transaction`
            UPDATE question_revisions
            SET is_current = false
            WHERE question_id = ${question.question_id}
              AND is_current
          `;
          await transaction`
            UPDATE question_revisions
            SET
              validation_status = 'APPROVED',
              is_current = true,
              visibility = 'STUDENT',
              reviewer_id = ${reviewerId},
              review_note = ${input.note},
              reviewed_at = ${reviewedAt}
            WHERE id = ${questionRevisionId}
          `;
          await transaction`
            INSERT INTO content_events (
              id,
              event_name,
              question_id,
              question_revision_id,
              payload,
              occurred_at
            ) VALUES (
              ${`evt_${randomUUID()}`},
              'content.approved',
              ${question.question_id},
              ${questionRevisionId},
              ${transaction.json({ revision: Number(question.revision), reviewer_id: reviewerId })},
              ${reviewedAt}
            )
          `;
        } else {
          await transaction`
            UPDATE question_revisions
            SET
              validation_status = 'REJECTED',
              is_current = false,
              visibility = 'PRIVATE',
              reviewer_id = ${reviewerId},
              review_note = ${input.note},
              reviewed_at = ${reviewedAt}
            WHERE id = ${questionRevisionId}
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
            ${input.decision === "APPROVE" ? "content.approved" : "content.rejected"},
            ${reviewerId},
            'question_revision',
            ${questionRevisionId},
            ${reviewedAt}
          )
        `;
        return { kind: "updated" } as const;
      });

      if (outcome.kind !== "updated") {
        return outcome;
      }
      return { kind: "updated", question: await readQuestionRevision(questionRevisionId) };
    },
  };
}
