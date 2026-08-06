import { describe, expect, it } from "vitest";

import { HealthResponseSchema } from "./health.js";

describe("HealthResponseSchema", () => {
  it("accepts the API health response contract", () => {
    const response = HealthResponseSchema.parse({
      status: "ok",
      service: "api",
      timestamp: "2026-08-06T04:00:00.000Z",
    });

    expect(response.status).toBe("ok");
  });

  it("rejects an invalid service name", () => {
    expect(() =>
      HealthResponseSchema.parse({
        status: "ok",
        service: "web",
        timestamp: "2026-08-06T04:00:00.000Z",
      }),
    ).toThrow();
  });
});
