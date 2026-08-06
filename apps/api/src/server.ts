import { GoogleGenAI } from "@google/genai";
import postgres from "postgres";

import { createGeminiAgentProvider } from "./agent/agent-provider.js";
import { registerAgentRoutes } from "./agent/agent-routes.js";
import { createPostgresAgentRecommendationStore } from "./agent/agent-store.js";
import { buildApp } from "./app.js";
import { registerAssessmentRoutes } from "./assessments/assessment-routes.js";
import { createPostgresAssessmentStore } from "./assessments/assessment-store.js";
import { createFirebaseAuthVerifier } from "./auth/firebase-auth.js";
import { registerContentRoutes } from "./content/content-routes.js";
import { createPostgresContentStore } from "./content/content-store.js";
import { readDatabaseConfig } from "./db/database-config.js";
import { registerMasteryRoutes } from "./mastery/mastery-routes.js";
import { createPostgresMasteryStore } from "./mastery/mastery-store.js";
import { registerReadinessRoutes } from "./operations/readiness-routes.js";
import { registerDailyPlanRoutes } from "./plans/daily-plan-routes.js";
import { createPostgresDailyPlanStore } from "./plans/daily-plan-store.js";
import { registerStudentRoutes } from "./students/student-routes.js";
import { createPostgresStudentStore } from "./students/student-store.js";
import { registerWellnessRoutes } from "./wellness/wellness-routes.js";
import { createPostgresWellnessStore } from "./wellness/wellness-store.js";

const databaseConfig = readDatabaseConfig(process.env);

const firebaseProjectId = process.env.FIREBASE_PROJECT_ID;
if (!firebaseProjectId) {
  throw new Error("FIREBASE_PROJECT_ID is required to start the API.");
}

const geminiApiKey = process.env.GEMINI_API_KEY;
if (!geminiApiKey) {
  throw new Error("GEMINI_API_KEY is required to start the API.");
}

const geminiModel = process.env.GEMINI_MODEL ?? "gemini-3.6-flash";
const geminiApiBaseUrl = process.env.GEMINI_API_BASE_URL;

const sql = postgres(databaseConfig.url, databaseConfig.options);
const authVerifier = createFirebaseAuthVerifier(firebaseProjectId);
const studentStore = createPostgresStudentStore(sql);
const wellnessStore = createPostgresWellnessStore(sql);

const app = await buildApp({
  logger: {
    redact: {
      paths: ["req.headers.authorization", "request.headers.authorization"],
      censor: "[REDACTED]",
    },
  },
});
await registerReadinessRoutes(app, async () => {
  await sql`SELECT 1`;
});
await wellnessStore.purgeExpired();
await registerStudentRoutes(app, studentStore, authVerifier);
await registerWellnessRoutes(app, studentStore, wellnessStore, authVerifier);
await registerDailyPlanRoutes(
  app,
  studentStore,
  createPostgresDailyPlanStore(sql),
  wellnessStore,
  authVerifier,
);
await registerAssessmentRoutes(
  app,
  studentStore,
  createPostgresAssessmentStore(sql),
  wellnessStore,
  authVerifier,
);
await registerContentRoutes(app, createPostgresContentStore(sql), authVerifier);
await registerMasteryRoutes(app, createPostgresMasteryStore(sql), authVerifier);
await registerAgentRoutes(
  app,
  studentStore,
  createPostgresDailyPlanStore(sql),
  createPostgresMasteryStore(sql),
  createPostgresAgentRecommendationStore(sql),
  createGeminiAgentProvider(
    new GoogleGenAI({
      apiKey: geminiApiKey,
      ...(geminiApiBaseUrl ? { httpOptions: { baseUrl: geminiApiBaseUrl } } : {}),
    }),
    geminiModel,
  ),
  authVerifier,
);
app.addHook("onClose", async () => {
  clearInterval(wellnessPurgeInterval);
  await sql.end();
});

const wellnessPurgeInterval = setInterval(
  () => {
    void wellnessStore
      .purgeExpired()
      .catch((error) => app.log.error(error, "Không thể xóa wellness check-in đã hết hạn."));
  },
  60 * 60 * 1_000,
);
wellnessPurgeInterval.unref();

const port = Number.parseInt(process.env.PORT ?? "3001", 10);

await app.listen({ host: "0.0.0.0", port });
