import {
  type AssessmentSubjectCode,
  type MasteryState,
  MasteryStateSchema,
} from "@smart-education/contracts";
import type { Sql } from "postgres";

export interface MasteryStore {
  getByAuthUserId(
    authUserId: string,
    subjectCode?: AssessmentSubjectCode,
  ): Promise<MasteryState[] | null>;
}

export function createPostgresMasteryStore(sql: Sql): MasteryStore {
  return {
    async getByAuthUserId(authUserId, subjectCode) {
      const [student] = await sql`
        SELECT id
        FROM students
        WHERE auth_user_id = ${authUserId}
      `;
      if (!student) {
        return null;
      }

      const subjectFilter = subjectCode ? sql`AND subject_code = ${subjectCode}` : sql``;
      const rows = await sql`
        SELECT
          student_id,
          skill_id,
          subject_code,
          probability,
          uncertainty,
          evidence_count,
          last_seen_at,
          model_version,
          updated_at
        FROM mastery_states
        WHERE student_id = ${student.id}
          ${subjectFilter}
        ORDER BY subject_code, probability, uncertainty DESC, skill_id
        LIMIT 500
      `;

      return rows.map((row) =>
        MasteryStateSchema.parse({
          student_id: row.student_id,
          skill_id: row.skill_id,
          subject_code: row.subject_code,
          probability: Number(row.probability),
          uncertainty: Number(row.uncertainty),
          evidence_count: Number(row.evidence_count),
          last_seen_at: new Date(row.last_seen_at).toISOString(),
          model_version: row.model_version,
          updated_at: new Date(row.updated_at).toISOString(),
        }),
      );
    },
  };
}
