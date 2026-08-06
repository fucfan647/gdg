import { describe, expect, it } from "vitest";

import { HealthResponseSchema, ReadinessResponseSchema } from "./health.js";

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

describe("ReadinessResponseSchema", () => {
  it("accepts a ready database check", () => {
    expect(
      ReadinessResponseSchema.parse({
        status: "ready",
        service: "api",
        checks: { database: "ok" },
        timestamp: "2026-08-06T04:00:00.000Z",
      }).checks.database,
    ).toBe("ok");
  });

  it("accepts an unavailable database without exposing an error detail", () => {
    expect(
      ReadinessResponseSchema.parse({
        status: "not_ready",
        service: "api",
        checks: { database: "error" },
        timestamp: "2026-08-06T04:00:00.000Z",
      }).status,
    ).toBe("not_ready");
  });

  it("rejects contradictory readiness state", () => {
    expect(() =>
      ReadinessResponseSchema.parse({
        status: "ready",
        service: "api",
        checks: { database: "error" },
        timestamp: "2026-08-06T04:00:00.000Z",
      }),
    ).toThrow();
  });
});
