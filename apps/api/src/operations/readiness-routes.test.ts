import { ReadinessResponseSchema } from "@smart-education/contracts";
import { describe, expect, it, vi } from "vitest";

import { buildApp } from "../app.js";
import { registerReadinessRoutes } from "./readiness-routes.js";

describe("GET /ready", () => {
  it("returns ready after the database probe succeeds", async () => {
    const checkDatabase = vi.fn(async () => undefined);
    const app = await buildApp();
    await registerReadinessRoutes(app, checkDatabase);

    const response = await app.inject({ method: "GET", url: "/ready" });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(ReadinessResponseSchema.parse(response.json())).toMatchObject({
      status: "ready",
      checks: { database: "ok" },
    });
    expect(checkDatabase).toHaveBeenCalledOnce();
  });

  it("returns a redacted 503 response after the database probe fails", async () => {
    const app = await buildApp();
    await registerReadinessRoutes(app, async () => {
      throw new Error("postgresql://user:secret@private-host/database");
    });

    const response = await app.inject({ method: "GET", url: "/ready" });
    await app.close();

    expect(response.statusCode).toBe(503);
    expect(ReadinessResponseSchema.parse(response.json())).toMatchObject({
      status: "not_ready",
      checks: { database: "error" },
    });
    expect(response.body).not.toContain("secret");
    expect(response.body).not.toContain("private-host");
  });
});
