import { randomUUID } from "node:crypto";

import {
  type CreateStudentRequest,
  type StudentProfile,
  StudentProfileSchema,
  type UpdateStudentRequest,
} from "@smart-education/contracts";
import type { Sql } from "postgres";

export class StudentAlreadyExistsError extends Error {
  constructor() {
    super("A student profile already exists for this authenticated user.");
    this.name = "StudentAlreadyExistsError";
  }
}

export interface StudentStore {
  create(authUserId: string, input: CreateStudentRequest): Promise<StudentProfile>;
  getByAuthUserId(authUserId: string): Promise<StudentProfile | null>;
  update(authUserId: string, input: UpdateStudentRequest): Promise<StudentProfile | null>;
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
        const insertedStudents = await transaction`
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
          ON CONFLICT (auth_user_id) DO NOTHING
          RETURNING id
        `;

        if (insertedStudents.length === 0) {
          throw new StudentAlreadyExistsError();
        }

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

    async getByAuthUserId(authUserId) {
      const [student] = await sql`
        SELECT
          students.id,
          students.grade,
          students.timezone,
          students.available_time_windows,
          students.target_sleep_window,
          students.created_at,
          students.updated_at,
          admission_goals.exam_year,
          admission_goals.target_total_score,
          jsonb_agg(
            jsonb_build_object(
              'subject_code', subject_goals.subject_code,
              'subject_name', subject_goals.subject_name,
              'current_score', subject_goals.current_score,
              'target_score', subject_goals.target_score
            )
            ORDER BY subject_goals.subject_code
          ) AS subject_goals
        FROM students
        JOIN admission_goals ON admission_goals.student_id = students.id
        JOIN subject_goals ON subject_goals.student_id = students.id
        WHERE students.auth_user_id = ${authUserId}
        GROUP BY students.id, admission_goals.exam_year, admission_goals.target_total_score
      `;

      if (!student) {
        return null;
      }

      return StudentProfileSchema.parse({
        student_id: student.id,
        grade: Number(student.grade),
        timezone: student.timezone,
        available_time_windows: student.available_time_windows,
        target_sleep_window: student.target_sleep_window,
        admissions_goal: {
          exam_year: Number(student.exam_year),
          target_total_score: Number(student.target_total_score),
          subject_goals: student.subject_goals.map((goal: Record<string, unknown>) => ({
            subject_code: goal.subject_code,
            subject_name: goal.subject_name,
            current_score: Number(goal.current_score),
            target_score: Number(goal.target_score),
          })),
        },
        created_at: new Date(student.created_at).toISOString(),
        updated_at: new Date(student.updated_at).toISOString(),
      });
    },

    async update(authUserId, input) {
      return sql.begin(async (transaction) => {
        const [student] = await transaction`
          SELECT
            id,
            grade,
            timezone,
            available_time_windows,
            target_sleep_window,
            created_at,
            updated_at
          FROM students
          WHERE auth_user_id = ${authUserId}
          FOR UPDATE
        `;

        if (!student) {
          return null;
        }

        const [admissionGoal] = await transaction`
          SELECT exam_year, target_total_score
          FROM admission_goals
          WHERE student_id = ${student.id}
        `;
        const subjectGoals = await transaction`
          SELECT subject_code, subject_name, current_score, target_score
          FROM subject_goals
          WHERE student_id = ${student.id}
          ORDER BY subject_code
        `;
        const currentProfile = StudentProfileSchema.parse({
          student_id: student.id,
          grade: Number(student.grade),
          timezone: student.timezone,
          available_time_windows: student.available_time_windows,
          target_sleep_window: student.target_sleep_window,
          admissions_goal: {
            exam_year: Number(admissionGoal?.exam_year),
            target_total_score: Number(admissionGoal?.target_total_score),
            subject_goals: subjectGoals.map((goal) => ({
              subject_code: goal.subject_code,
              subject_name: goal.subject_name,
              current_score: Number(goal.current_score),
              target_score: Number(goal.target_score),
            })),
          },
          created_at: new Date(student.created_at).toISOString(),
          updated_at: new Date(student.updated_at).toISOString(),
        });
        const nextAdmissionsGoal = input.admissions_goal ?? currentProfile.admissions_goal;
        const targetTotalScore = nextAdmissionsGoal.subject_goals.reduce(
          (total, goal) => total + goal.target_score,
          0,
        );
        const timestamp = new Date().toISOString();

        await transaction`
          UPDATE students
          SET
            timezone = ${input.timezone ?? currentProfile.timezone},
            available_time_windows = ${transaction.json(
              input.available_time_windows ?? currentProfile.available_time_windows,
            )},
            target_sleep_window = ${transaction.json(
              input.target_sleep_window ?? currentProfile.target_sleep_window,
            )},
            updated_at = ${timestamp}
          WHERE id = ${student.id}
        `;
        await transaction`
          UPDATE admission_goals
          SET
            exam_year = ${nextAdmissionsGoal.exam_year},
            target_total_score = ${targetTotalScore}
          WHERE student_id = ${student.id}
        `;
        await transaction`
          DELETE FROM subject_goals
          WHERE student_id = ${student.id}
        `;

        const nextSubjectGoals = nextAdmissionsGoal.subject_goals.map((goal) => ({
          student_id: student.id,
          subject_code: goal.subject_code,
          subject_name: goal.subject_name,
          current_score: goal.current_score,
          target_score: goal.target_score,
        }));
        await transaction`
          INSERT INTO subject_goals ${transaction(
            nextSubjectGoals,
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
            ${`aud_${randomUUID()}`},
            'student.updated',
            ${authUserId},
            'student',
            ${student.id},
            ${timestamp}
          )
        `;

        return StudentProfileSchema.parse({
          student_id: student.id,
          grade: currentProfile.grade,
          timezone: input.timezone ?? currentProfile.timezone,
          available_time_windows:
            input.available_time_windows ?? currentProfile.available_time_windows,
          target_sleep_window: input.target_sleep_window ?? currentProfile.target_sleep_window,
          admissions_goal: {
            exam_year: nextAdmissionsGoal.exam_year,
            subject_goals: nextAdmissionsGoal.subject_goals,
            target_total_score: targetTotalScore,
          },
          created_at: currentProfile.created_at,
          updated_at: timestamp,
        });
      });
    },
  };
}
