import { fileURLToPath } from "node:url";

import postgres from "postgres";

import { readDatabaseConfig } from "./database-config.js";

const databaseConfig = readDatabaseConfig(process.env);
const sql = postgres(databaseConfig.url, { ...databaseConfig.options, max: 1 });

try {
  const migrationPaths = [
    fileURLToPath(new URL("../../migrations/001_student_profiles.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/002_student_ownership.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/003_audit_events.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/004_student_profile_lifecycle.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/005_daily_plans.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/006_assessments.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/007_content_review.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/008_mastery_adaptive.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/009_agent_recommendations.sql", import.meta.url)),
    fileURLToPath(new URL("../../migrations/010_wellness_guardrails.sql", import.meta.url)),
  ];

  for (const migrationPath of migrationPaths) {
    await sql.file(migrationPath);
  }
} finally {
  await sql.end();
}
