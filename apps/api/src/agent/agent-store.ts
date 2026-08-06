import { randomUUID } from "node:crypto";

import {
  type AgentRecommendation,
  type AgentRecommendationOutput,
  type AgentRecommendationRequest,
  AgentRecommendationSchema,
  type AgentTokenUsage,
} from "@smart-education/contracts";
import type { JSONValue, Sql } from "postgres";
import { AGENT_PROMPT_VERSION } from "./agent-prompt.js";
import type { AgentAcademicContext } from "./agent-provider.js";

export interface StoredAgentRecommendation {
  inputHash: string;
  recommendation: AgentRecommendation;
}

export interface CreateAgentRecommendationInput {
  request: AgentRecommendationRequest;
  studentId: string;
  planId: string;
  planVersion: number;
  inputHash: string;
  context: AgentAcademicContext;
  output: AgentRecommendationOutput;
  modelId: string;
  modelVersion: string;
  tokenUsage: AgentTokenUsage;
}

export type CreateAgentRecommendationOutcome =
  | { kind: "not_found" }
  | { kind: "conflict" }
  | { kind: "created" | "replayed"; recommendation: AgentRecommendation };

export interface AgentRecommendationStore {
  getByRequestId(authUserId: string, requestId: string): Promise<StoredAgentRecommendation | null>;
  create(
    authUserId: string,
    input: CreateAgentRecommendationInput,
  ): Promise<CreateAgentRecommendationOutcome>;
}

function parseRecommendation(row: Record<string, unknown>) {
  return AgentRecommendationSchema.parse({
    recommendation_id: row.id,
    request_id: row.request_id,
    student_id: row.student_id,
    date: new Date(row.recommendation_date as string | Date).toISOString().slice(0, 10),
    learning_goal: row.learning_goal,
    plan_id: row.plan_id,
    plan_version: Number(row.plan_version),
    prompt_version: row.prompt_version,
    model_id: row.model_id,
    model_version: row.model_version,
    output: row.output,
    token_usage: {
      prompt_tokens: row.prompt_token_count === null ? null : Number(row.prompt_token_count),
      candidate_tokens:
        row.candidate_token_count === null ? null : Number(row.candidate_token_count),
      total_tokens: row.total_token_count === null ? null : Number(row.total_token_count),
    },
    generated_at: new Date(row.generated_at as string | Date).toISOString(),
  });
}

export function createPostgresAgentRecommendationStore(sql: Sql): AgentRecommendationStore {
  return {
    async getByRequestId(authUserId, requestId) {
      const [row] = await sql`
        SELECT agent_recommendations.*
        FROM agent_recommendations
        JOIN students ON students.id = agent_recommendations.student_id
        WHERE students.auth_user_id = ${authUserId}
          AND agent_recommendations.request_id = ${requestId}
      `;
      if (!row) {
        return null;
      }

      return {
        inputHash: row.input_hash,
        recommendation: parseRecommendation(row),
      };
    },

    async create(authUserId, input) {
      return sql.begin(async (transaction) => {
        const [student] = await transaction`
          SELECT id
          FROM students
          WHERE auth_user_id = ${authUserId}
          FOR UPDATE
        `;
        if (!student || student.id !== input.studentId) {
          return { kind: "not_found" };
        }

        const recommendationId = `rec_${randomUUID()}`;
        const generatedAt = new Date().toISOString();
        const inserted = await transaction`
          INSERT INTO agent_recommendations (
            id,
            student_id,
            request_id,
            recommendation_date,
            learning_goal,
            plan_id,
            plan_version,
            input_hash,
            context_snapshot,
            output,
            prompt_version,
            model_id,
            model_version,
            prompt_token_count,
            candidate_token_count,
            total_token_count,
            generated_at
          ) VALUES (
            ${recommendationId},
            ${student.id},
            ${input.request.request_id},
            ${input.request.date},
            ${input.request.learning_goal},
            ${input.planId},
            ${input.planVersion},
            ${input.inputHash},
            ${transaction.json(input.context as unknown as JSONValue)},
            ${transaction.json(input.output)},
            ${AGENT_PROMPT_VERSION},
            ${input.modelId},
            ${input.modelVersion},
            ${input.tokenUsage.prompt_tokens},
            ${input.tokenUsage.candidate_tokens},
            ${input.tokenUsage.total_tokens},
            ${generatedAt}
          )
          ON CONFLICT (student_id, request_id) DO NOTHING
          RETURNING *
        `;

        if (inserted[0]) {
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
              'agent.recommendation_created',
              ${authUserId},
              'agent_recommendation',
              ${recommendationId},
              ${generatedAt}
            )
          `;

          return { kind: "created", recommendation: parseRecommendation(inserted[0]) };
        }

        const [existing] = await transaction`
          SELECT *
          FROM agent_recommendations
          WHERE student_id = ${student.id}
            AND request_id = ${input.request.request_id}
        `;
        if (!existing) {
          throw new Error("Không thể đọc lại agent recommendation sau xung đột idempotency.");
        }
        if (existing.input_hash !== input.inputHash) {
          return { kind: "conflict" };
        }
        return { kind: "replayed", recommendation: parseRecommendation(existing) };
      });
    },
  };
}
