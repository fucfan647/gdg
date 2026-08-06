import postgres from "postgres";

import { buildApp } from "./app.js";
import { createFirebaseAuthVerifier } from "./auth/firebase-auth.js";
import { registerStudentRoutes } from "./students/student-routes.js";
import { createPostgresStudentStore } from "./students/student-store.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to start the API.");
}

const firebaseProjectId = process.env.FIREBASE_PROJECT_ID;
if (!firebaseProjectId) {
  throw new Error("FIREBASE_PROJECT_ID is required to start the API.");
}

const sql = postgres(databaseUrl);

const app = buildApp({ logger: true });
await registerStudentRoutes(
  app,
  createPostgresStudentStore(sql),
  createFirebaseAuthVerifier(firebaseProjectId),
);
app.addHook("onClose", async () => {
  await sql.end();
});

const port = Number.parseInt(process.env.PORT ?? "3001", 10);

await app.listen({ host: "0.0.0.0", port });
