import postgres from "postgres";

import { buildApp } from "./app.js";
import { registerStudentRoutes } from "./students/student-routes.js";
import { createPostgresStudentStore } from "./students/student-store.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to start the API.");
}

const sql = postgres(databaseUrl);

const app = buildApp({ logger: true });
registerStudentRoutes(app, createPostgresStudentStore(sql));
app.addHook("onClose", async () => {
  await sql.end();
});

const port = Number.parseInt(process.env.PORT ?? "3001", 10);

await app.listen({ host: "0.0.0.0", port });
