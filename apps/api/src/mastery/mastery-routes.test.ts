import { MasteryResponseSchema, MasteryStateSchema } from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import { registerMasteryRoutes } from "./mastery-routes.js";
import type { MasteryStore } from "./mastery-store.js";

const mastery = MasteryStateSchema.parse({
  student_id: "stu_123e4567-e89b-12d3-a456-426614174000",
  skill_id: "MATH_DERIVATIVE_01",
  subject_code: "MATH",
  probability: 0.62,
  uncertainty: 0.88,
  evidence_count: 1,
  last_seen_at: "2026-08-06T08:05:00.000Z",
  model_version: "elo-fractional-v1",
  updated_at: "2026-08-06T08:05:00.000Z",
});

const authVerifier: AuthVerifier = {
  verifyIdToken: vi.fn(async () => ({
    userId: "firebase-user-123",
    isContentReviewer: false,
  })),
};

describe("GET /v1/mastery", () => {
  it("returns mastery owned by the authenticated student", async () => {
    const getByAuthUserId = vi.fn(async () => [mastery]);
    const store: MasteryStore = { getByAuthUserId };
    const app = await buildApp();
    await registerMasteryRoutes(app, store, authVerifier);

    const response = await app.inject({
      method: "GET",
      url: "/v1/mastery?subject_code=MATH",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(MasteryResponseSchema.parse(response.json()).items[0]?.probability).toBe(0.62);
    expect(getByAuthUserId).toHaveBeenCalledWith("firebase-user-123", "MATH");
  });

  it("returns an empty list before the first auto-graded attempt", async () => {
    const app = await buildApp();
    await registerMasteryRoutes(app, { getByAuthUserId: vi.fn(async () => []) }, authVerifier);

    const response = await app.inject({
      method: "GET",
      url: "/v1/mastery",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(MasteryResponseSchema.parse(response.json()).items).toEqual([]);
  });

  it("requires a profile and validates the subject filter", async () => {
    const getByAuthUserId = vi.fn<MasteryStore["getByAuthUserId"]>(async () => null);
    const app = await buildApp();
    await registerMasteryRoutes(app, { getByAuthUserId }, authVerifier);

    const invalid = await app.inject({
      method: "GET",
      url: "/v1/mastery?subject_code=LITERATURE",
      headers: { authorization: "Bearer valid-token" },
    });
    const missing = await app.inject({
      method: "GET",
      url: "/v1/mastery",
      headers: { authorization: "Bearer valid-token" },
    });
    await app.close();

    expect(invalid.statusCode).toBe(400);
    expect(getByAuthUserId).toHaveBeenCalledTimes(1);
    expect(missing.statusCode).toBe(404);
  });
});
