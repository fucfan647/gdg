import { randomUUID } from "node:crypto";

import {
  type CreateStudentRequest,
  type StudentProfile,
  StudentProfileSchema,
} from "@smart-education/contracts";
import type { Sql } from "postgres";

export interface StudentStore {
  create(authUserId: string, input: CreateStudentRequest): Promise<StudentProfile>;
}

export function createPostgresStudentStore(sql: Sql): StudentStore {
  return {
    async create(authUserId, input) {
      const studentId = `stu_${randomUUID()}`;
      const auditEventId = `aud_${randomUUID()}`;
      const timestamp = new Date().toISOString();
      const targetTotalScore = input.admissions_goal.subject_goals.reduce(
        (total, goal) => total + goal.target_score,
        0,
      );

      await sql.begin(async (transaction) => {
        await transaction`
          INSERT INTO students (
            id,
            auth_user_id,
            grade,
            timezone,
            available_time_windows,
            target_sleep_window,
            created_at,
            updated_at
          ) VALUES (
            ${studentId},
            ${authUserId},
            ${input.grade},
            ${input.timezone},
            ${transaction.json(input.available_time_windows)},
            ${transaction.json(input.target_sleep_window)},
            ${timestamp},
            ${timestamp}
          )
        `;

        await transaction`
          INSERT INTO admission_goals (student_id, exam_year, target_total_score)
          VALUES (${studentId}, ${input.admissions_goal.exam_year}, ${targetTotalScore})
        `;

        const subjectGoals = input.admissions_goal.subject_goals.map((goal) => ({
          student_id: studentId,
          subject_code: goal.subject_code,
          subject_name: goal.subject_name,
          current_score: goal.current_score,
          target_score: goal.target_score,
        }));

        await transaction`
          INSERT INTO subject_goals ${transaction(
            subjectGoals,
            "student_id",
            "subject_code",
            "subject_name",
            "current_score",
            "target_score",
          )}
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
            ${auditEventId},
            'student.created',
            ${authUserId},
            'student',
            ${studentId},
            ${timestamp}
          )
        `;
      });

      return StudentProfileSchema.parse({
        ...input,
        student_id: studentId,
        admissions_goal: {
          ...input.admissions_goal,
          target_total_score: targetTotalScore,
        },
        created_at: timestamp,
        updated_at: timestamp,
      });
    },
  };
}
