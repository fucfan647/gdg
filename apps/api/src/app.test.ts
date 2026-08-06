import { HealthResponseSchema } from "@smart-education/contracts";
import { describe, expect, it } from "vitest";

import { buildApp } from "./app.js";

describe("GET /health", () => {
  it("returns a contract-compliant health response", async () => {
    const app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/health" });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(HealthResponseSchema.parse(response.json())).toMatchObject({
      status: "ok",
      service: "api",
    });
  });
});
