import { HealthResponseSchema } from "@smart-education/contracts";
import { describe, expect, it } from "vitest";

import { buildApp } from "./app.js";

describe("GET /health", () => {
  it("returns a contract-compliant health response", async () => {
    const app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/health" });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(HealthResponseSchema.parse(response.json())).toMatchObject({
      status: "ok",
      service: "api",
    });
  });

  it("logs the route template without the query string", async () => {
    const logs: string[] = [];
    const app = await buildApp({
      logger: {
        level: "info",
        stream: {
          write(message) {
            logs.push(message);
          },
        },
      },
    });

    await app.inject({ method: "GET", url: "/health?private-value=must-not-be-logged" });
    await app.close();

    const requestLog = logs
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((entry) => entry.event === "http.request.completed");
    expect(requestLog).toMatchObject({
      method: "GET",
      route: "/health",
      status_code: 200,
    });
    expect(logs.join("\n")).not.toContain("must-not-be-logged");
  });

  it("logs an unexpected error type without its message", async () => {
    const logs: string[] = [];
    const app = await buildApp({
      logger: {
        level: "info",
        stream: {
          write(message) {
            logs.push(message);
          },
        },
      },
    });
    app.get("/failure", async () => {
      throw new Error("private-error-detail");
    });

    const response = await app.inject({ method: "GET", url: "/failure" });
    await app.close();

    const errorLog = logs
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((entry) => entry.event === "http.request.failed");
    expect(response.statusCode).toBe(500);
    expect(errorLog).toMatchObject({
      method: "GET",
      route: "/failure",
      status_code: 500,
      error_type: "Error",
    });
    expect(logs.join("\n")).not.toContain("private-error-detail");
  });
});
