import { fileURLToPath } from "node:url";

import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run migrations.");
}

const sql = postgres(databaseUrl, { max: 1 });

try {
  const migrationPath = fileURLToPath(
    new URL("../../migrations/001_student_profiles.sql", import.meta.url),
  );
  await sql.file(migrationPath);
} finally {
  await sql.end();
}
