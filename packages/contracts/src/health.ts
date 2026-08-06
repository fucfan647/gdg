import { z } from "zod";

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("api"),
  timestamp: z.iso.datetime(),
});

export const ReadinessResponseSchema = z
  .object({
    status: z.enum(["ready", "not_ready"]),
    service: z.literal("api"),
    checks: z
      .object({
        database: z.enum(["ok", "error"]),
      })
      .strict(),
    timestamp: z.iso.datetime(),
  })
  .strict()
  .superRefine((response, context) => {
    if (
      (response.status === "ready" && response.checks.database !== "ok") ||
      (response.status === "not_ready" && response.checks.database !== "error")
    ) {
      context.addIssue({
        code: "custom",
        path: ["checks", "database"],
        message: "Trạng thái readiness phải khớp trạng thái database.",
      });
    }
  });

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
