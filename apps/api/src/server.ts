import postgres from "postgres";

import { buildApp } from "./app.js";
import { registerAssessmentRoutes } from "./assessments/assessment-routes.js";
import { createPostgresAssessmentStore } from "./assessments/assessment-store.js";
import { createFirebaseAuthVerifier } from "./auth/firebase-auth.js";
import { registerContentRoutes } from "./content/content-routes.js";
import { createPostgresContentStore } from "./content/content-store.js";
import { registerMasteryRoutes } from "./mastery/mastery-routes.js";
import { createPostgresMasteryStore } from "./mastery/mastery-store.js";
import { registerDailyPlanRoutes } from "./plans/daily-plan-routes.js";
import { createPostgresDailyPlanStore } from "./plans/daily-plan-store.js";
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
const authVerifier = createFirebaseAuthVerifier(firebaseProjectId);
const studentStore = createPostgresStudentStore(sql);

const app = await buildApp({ logger: true });
await registerStudentRoutes(app, studentStore, authVerifier);
await registerDailyPlanRoutes(app, studentStore, createPostgresDailyPlanStore(sql), authVerifier);
await registerAssessmentRoutes(app, studentStore, createPostgresAssessmentStore(sql), authVerifier);
await registerContentRoutes(app, createPostgresContentStore(sql), authVerifier);
await registerMasteryRoutes(app, createPostgresMasteryStore(sql), authVerifier);
app.addHook("onClose", async () => {
  await sql.end();
});

const port = Number.parseInt(process.env.PORT ?? "3001", 10);

await app.listen({ host: "0.0.0.0", port });
