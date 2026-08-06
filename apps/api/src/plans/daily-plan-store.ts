import { randomUUID } from "node:crypto";

import { type DailyPlan, DailyPlanSchema } from "@smart-education/contracts";
import type { Sql } from "postgres";

import type { DailyPlanDraft } from "./deterministic-planner.js";

export interface DailyPlanStore {
  createCurrent(authUserId: string, draft: DailyPlanDraft): Promise<DailyPlan | null>;
  getCurrent(authUserId: string, date: string): Promise<DailyPlan | null>;
}

export function createPostgresDailyPlanStore(sql: Sql): DailyPlanStore {
  return {
    async createCurrent(authUserId, draft) {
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

        const [latestPlan] = await transaction`
          SELECT COALESCE(MAX(version), 0) AS version
          FROM daily_plans
          WHERE student_id = ${student.id}
            AND plan_date = ${draft.date}
        `;
        const version = Number(latestPlan?.version) + 1;
        const planId = `pln_${randomUUID()}`;
        const createdAt = new Date().toISOString();
        const blocks = draft.blocks.map((block) => ({
          ...block,
          block_id: `blk_${randomUUID()}`,
        }));

        await transaction`
          UPDATE daily_plans
          SET is_current = false
          WHERE student_id = ${student.id}
            AND plan_date = ${draft.date}
            AND is_current
        `;
        await transaction`
          INSERT INTO daily_plans (
            id,
            student_id,
            plan_date,
            version,
            is_current,
            timezone,
            plan_status,
            total_study_minutes,
            load_change_percent,
            assumptions,
            algorithm_version,
            source_wellness_check_in_id,
            wellness_policy_version,
            source_profile_updated_at,
            created_at
          ) VALUES (
            ${planId},
            ${student.id},
            ${draft.date},
            ${version},
            true,
            ${draft.timezone},
            ${draft.plan_status},
            ${draft.total_study_minutes},
            ${draft.load_change_percent},
            ${transaction.json(draft.assumptions)},
            ${draft.algorithm_version},
            ${draft.source_wellness_check_in_id},
            ${draft.wellness_policy_version},
            ${draft.source_profile_updated_at},
            ${createdAt}
          )
        `;

        if (blocks.length > 0) {
          await transaction`
            INSERT INTO daily_plan_blocks ${transaction(
              blocks.map((block, index) => ({
                id: block.block_id,
                plan_id: planId,
                position: index + 1,
                start_time: block.start_time,
                end_time: block.end_time,
                subject_code: block.subject_code,
                subject_name: block.subject,
                topic: block.topic,
                activity: block.activity,
                method: block.method,
                expected_outcome: block.expected_outcome,
                intensity: block.intensity,
                break_after_minutes: block.break_after_minutes,
                study_minutes: block.study_minutes,
              })),
              "id",
              "plan_id",
              "position",
              "start_time",
              "end_time",
              "subject_code",
              "subject_name",
              "topic",
              "activity",
              "method",
              "expected_outcome",
              "intensity",
              "break_after_minutes",
              "study_minutes",
            )}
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
            'plan.generated',
            ${authUserId},
            'daily_plan',
            ${planId},
            ${createdAt}
          )
        `;

        return DailyPlanSchema.parse({
          ...draft,
          plan_id: planId,
          student_id: student.id,
          version,
          blocks,
          created_at: createdAt,
        });
      });
    },

    async getCurrent(authUserId, date) {
      const [plan] = await sql`
        SELECT
          daily_plans.id,
          daily_plans.student_id,
          daily_plans.plan_date,
          daily_plans.version,
          daily_plans.timezone,
          daily_plans.plan_status,
          daily_plans.total_study_minutes,
          daily_plans.load_change_percent,
          daily_plans.assumptions,
          daily_plans.algorithm_version,
          daily_plans.source_wellness_check_in_id,
          daily_plans.wellness_policy_version,
          daily_plans.source_profile_updated_at,
          daily_plans.created_at,
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'block_id', daily_plan_blocks.id,
                'start_time', daily_plan_blocks.start_time,
                'end_time', daily_plan_blocks.end_time,
                'subject_code', daily_plan_blocks.subject_code,
                'subject', daily_plan_blocks.subject_name,
                'topic', daily_plan_blocks.topic,
                'activity', daily_plan_blocks.activity,
                'method', daily_plan_blocks.method,
                'expected_outcome', daily_plan_blocks.expected_outcome,
                'intensity', daily_plan_blocks.intensity,
                'break_after_minutes', daily_plan_blocks.break_after_minutes,
                'study_minutes', daily_plan_blocks.study_minutes
              )
              ORDER BY daily_plan_blocks.position
            ) FILTER (WHERE daily_plan_blocks.id IS NOT NULL),
            '[]'::jsonb
          ) AS blocks
        FROM daily_plans
        JOIN students ON students.id = daily_plans.student_id
        LEFT JOIN daily_plan_blocks ON daily_plan_blocks.plan_id = daily_plans.id
        WHERE students.auth_user_id = ${authUserId}
          AND daily_plans.plan_date = ${date}
          AND daily_plans.is_current
        GROUP BY daily_plans.id
      `;

      if (!plan) {
        return null;
      }

      return DailyPlanSchema.parse({
        plan_id: plan.id,
        student_id: plan.student_id,
        date: new Date(plan.plan_date).toISOString().slice(0, 10),
        timezone: plan.timezone,
        version: Number(plan.version),
        plan_status: plan.plan_status,
        total_study_minutes: Number(plan.total_study_minutes),
        load_change_percent: Number(plan.load_change_percent),
        assumptions: plan.assumptions,
        blocks: plan.blocks.map((block: Record<string, unknown>) => ({
          ...block,
          start_time: String(block.start_time).slice(0, 5),
          end_time: String(block.end_time).slice(0, 5),
          break_after_minutes: Number(block.break_after_minutes),
          study_minutes: Number(block.study_minutes),
        })),
        algorithm_version: plan.algorithm_version,
        source_wellness_check_in_id: plan.source_wellness_check_in_id,
        wellness_policy_version: plan.wellness_policy_version,
        source_profile_updated_at: new Date(plan.source_profile_updated_at).toISOString(),
        created_at: new Date(plan.created_at).toISOString(),
      });
    },
  };
}
