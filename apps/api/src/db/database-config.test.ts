import { describe, expect, it } from "vitest";

import { readDatabaseConfig } from "./database-config.js";

describe("readDatabaseConfig", () => {
  it("uses a TCP database URL for local development", () => {
    expect(
      readDatabaseConfig({ DATABASE_URL: "postgresql://user:password@postgres:5432/app" }),
    ).toEqual({
      url: "postgresql://user:password@postgres:5432/app",
      options: {},
    });
  });

  it("adds the Cloud SQL Unix socket path for Cloud Run", () => {
    expect(
      readDatabaseConfig({
        DATABASE_URL: "postgresql://user:password@localhost/app",
        DATABASE_SOCKET_PATH: "/cloudsql/project:asia-southeast1:app-staging/.s.PGSQL.5432",
      }),
    ).toEqual({
      url: "postgresql://user:password@localhost/app",
      options: {
        path: "/cloudsql/project:asia-southeast1:app-staging/.s.PGSQL.5432",
      },
    });
  });

  it("rejects a missing database URL", () => {
    expect(() => readDatabaseConfig({})).toThrow("DATABASE_URL is required.");
  });
});
