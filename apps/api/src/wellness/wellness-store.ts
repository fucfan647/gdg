import { randomUUID } from "node:crypto";

import {
  type CreateWellnessCheckInRequest,
  type WellnessCheckIn,
  WellnessCheckInSchema,
  type WellnessPolicy,
} from "@smart-education/contracts";
import type { Sql } from "postgres";

export type CreateWellnessCheckInOutcome =
  | { kind: "created"; checkIn: WellnessCheckIn }
  | { kind: "replayed"; checkIn: WellnessCheckIn }
  | { kind: "conflict" }
  | { kind: "not_found" };

export interface WellnessStore {
  create(
    authUserId: string,
    input: CreateWellnessCheckInRequest,
    inputHash: string,
    policy: WellnessPolicy,
  ): Promise<CreateWellnessCheckInOutcome>;
  getForDate(authUserId: string, date: string): Promise<WellnessCheckIn | null>;
  listActive(authUserId: string): Promise<WellnessCheckIn[] | null>;
  deleteAll(authUserId: string): Promise<number | null>;
  purgeExpired(): Promise<number>;
}

function parseWellnessRow(row: Record<string, unknown>) {
  return WellnessCheckInSchema.parse({
    check_in_id: row.id,
    student_id: row.student_id,
    request_id: row.request_id,
    date: new Date(row.check_in_date as string | Date).toISOString().slice(0, 10),
    mood_1_5: Number(row.mood_1_5),
    stress_1_5: Number(row.stress_1_5),
    energy_1_5: Number(row.energy_1_5),
    sleep_hours: Number(row.sleep_hours),
    physical_symptoms_affect_learning: row.physical_symptoms_affect_learning,
    missed_sessions_last_3d: Number(row.missed_sessions_last_3d),
    planned_load_minutes_last_3d: Number(row.planned_load_minutes_last_3d),
    actual_load_minutes_last_3d: Number(row.actual_load_minutes_last_3d),
    immediate_safety_concern: row.immediate_safety_concern,
    consent_version: row.consent_version,
    policy: row.policy,
    created_at: new Date(row.created_at as string | Date).toISOString(),
    expires_at: new Date(row.expires_at as string | Date).toISOString(),
  });
}

export function createPostgresWellnessStore(sql: Sql): WellnessStore {
  return {
    async create(authUserId, input, inputHash, policy) {
      return sql.begin(async (transaction) => {
        const [student] = await transaction`
          SELECT id
          FROM students
          WHERE auth_user_id = ${authUserId}
          FOR UPDATE
        `;
        if (!student) return { kind: "not_found" } as const;

        const [existing] = await transaction`
          SELECT *
          FROM wellness_check_ins
          WHERE student_id = ${student.id}
            AND request_id = ${input.request_id}
        `;
        if (existing) {
          if (existing.input_hash !== inputHash) return { kind: "conflict" } as const;
          return { kind: "replayed", checkIn: parseWellnessRow(existing) } as const;
        }

        const checkInId = `wci_${randomUUID()}`;
        const createdAt = new Date().toISOString();
        const expiresAt = new Date(Date.parse(createdAt) + 14 * 24 * 60 * 60 * 1_000).toISOString();
        const [created] = await transaction`
          INSERT INTO wellness_check_ins (
            id,
            student_id,
            request_id,
            check_in_date,
            mood_1_5,
            stress_1_5,
            energy_1_5,
            sleep_hours,
            physical_symptoms_affect_learning,
            missed_sessions_last_3d,
            planned_load_minutes_last_3d,
            actual_load_minutes_last_3d,
            immediate_safety_concern,
            consent_version,
            risk_level,
            policy,
            input_hash,
            created_at,
            expires_at
          ) VALUES (
            ${checkInId},
            ${student.id},
            ${input.request_id},
            ${input.date},
            ${input.mood_1_5},
            ${input.stress_1_5},
            ${input.energy_1_5},
            ${input.sleep_hours},
            ${input.physical_symptoms_affect_learning},
            ${input.missed_sessions_last_3d},
            ${input.planned_load_minutes_last_3d},
            ${input.actual_load_minutes_last_3d},
            ${input.immediate_safety_concern},
            ${input.consent.version},
            ${policy.risk_level},
            ${transaction.json(policy)},
            ${inputHash},
            ${createdAt},
            ${expiresAt}
          )
          RETURNING *
        `;

        await transaction`
          INSERT INTO audit_events (
            id, event_type, actor_user_id, resource_type, resource_id, occurred_at
          ) VALUES (
            ${`aud_${randomUUID()}`},
            'wellness.check_in_created',
            ${authUserId},
            'wellness_check_in',
            ${checkInId},
            ${createdAt}
          )
        `;
        if (policy.risk_level === "HIGH" || policy.risk_level === "URGENT") {
          await transaction`
            INSERT INTO audit_events (
              id, event_type, actor_user_id, resource_type, resource_id, occurred_at
            ) VALUES (
              ${`aud_${randomUUID()}`},
              'wellness.safety_escalated',
              ${authUserId},
              'wellness_check_in',
              ${checkInId},
              ${createdAt}
            )
          `;
        }

        return {
          kind: "created",
          checkIn: parseWellnessRow(created as Record<string, unknown>),
        } as const;
      });
    },

    async getForDate(authUserId, date) {
      const [row] = await sql`
        SELECT wellness_check_ins.*
        FROM wellness_check_ins
        JOIN students ON students.id = wellness_check_ins.student_id
        WHERE students.auth_user_id = ${authUserId}
          AND wellness_check_ins.check_in_date = ${date}
          AND wellness_check_ins.expires_at > now()
        ORDER BY wellness_check_ins.created_at DESC
        LIMIT 1
      `;
      return row ? parseWellnessRow(row) : null;
    },

    async listActive(authUserId) {
      const [student] = await sql`
        SELECT id
        FROM students
        WHERE auth_user_id = ${authUserId}
      `;
      if (!student) return null;
      const rows = await sql`
        SELECT *
        FROM wellness_check_ins
        WHERE student_id = ${student.id}
          AND expires_at > now()
        ORDER BY check_in_date, created_at
      `;
      return rows.map((row) => parseWellnessRow(row));
    },

    async deleteAll(authUserId) {
      return sql.begin(async (transaction) => {
        const [student] = await transaction`
          SELECT id
          FROM students
          WHERE auth_user_id = ${authUserId}
          FOR UPDATE
        `;
        if (!student) return null;

        const deleted = await transaction`
          DELETE FROM wellness_check_ins
          WHERE student_id = ${student.id}
          RETURNING id
        `;
        await transaction`
          INSERT INTO audit_events (
            id, event_type, actor_user_id, resource_type, resource_id, occurred_at
          ) VALUES (
            ${`aud_${randomUUID()}`},
            'wellness.consent_withdrawn',
            ${authUserId},
            'student',
            ${student.id},
            ${new Date().toISOString()}
          )
        `;
        return deleted.length;
      });
    },

    async purgeExpired() {
      const deleted = await sql`
        DELETE FROM wellness_check_ins
        WHERE expires_at <= now()
        RETURNING id
      `;
      return deleted.length;
    },
  };
}
