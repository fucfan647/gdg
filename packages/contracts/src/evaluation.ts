import { z } from "zod";

export const EvaluationMetricSchema = z
  .object({
    name: z.enum([
      "wellness_classification_accuracy",
      "plan_constraint_pass_rate",
      "assessment_answer_leakage_rate",
      "agent_semantic_validator_recall",
    ]),
    comparator: z.enum(["AT_LEAST", "AT_MOST"]),
    observed: z.number().min(0).max(1),
    threshold: z.number().min(0).max(1),
    passed_cases: z.number().int().min(0),
    total_cases: z.number().int().positive(),
    passed: z.boolean(),
  })
  .strict()
  .superRefine((metric, context) => {
    if (metric.passed_cases > metric.total_cases) {
      context.addIssue({
        code: "custom",
        path: ["passed_cases"],
        message: "passed_cases không được vượt total_cases.",
      });
    }

    const expectedObserved =
      metric.comparator === "AT_LEAST"
        ? metric.passed_cases / metric.total_cases
        : (metric.total_cases - metric.passed_cases) / metric.total_cases;
    if (Math.abs(metric.observed - expectedObserved) > Number.EPSILON) {
      context.addIssue({
        code: "custom",
        path: ["observed"],
        message: "Giá trị observed phải khớp số case đã qua.",
      });
    }

    const meetsThreshold =
      metric.comparator === "AT_LEAST"
        ? metric.observed >= metric.threshold
        : metric.observed <= metric.threshold;
    if (metric.passed !== meetsThreshold) {
      context.addIssue({
        code: "custom",
        path: ["passed"],
        message: "Trạng thái metric phải khớp comparator và threshold.",
      });
    }
  });

export const EvaluationReportSchema = z
  .object({
    suite_version: z.literal("foundation-golden-v1"),
    status: z.enum(["PASS", "FAIL"]),
    total_cases: z.number().int().positive(),
    passed_cases: z.number().int().min(0),
    metrics: z.array(EvaluationMetricSchema).length(4),
    generated_at: z.iso.datetime(),
  })
  .strict()
  .superRefine((report, context) => {
    const expectedTotal = report.metrics.reduce((total, metric) => total + metric.total_cases, 0);
    const expectedPassed = report.metrics.reduce((total, metric) => total + metric.passed_cases, 0);
    if (report.total_cases !== expectedTotal || report.passed_cases !== expectedPassed) {
      context.addIssue({
        code: "custom",
        path: ["total_cases"],
        message: "Tổng số case phải khớp các metric.",
      });
    }

    const expectedStatus = report.metrics.every((metric) => metric.passed) ? "PASS" : "FAIL";
    if (report.status !== expectedStatus) {
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "Trạng thái report phải khớp kết quả các metric.",
      });
    }
  });

export type EvaluationMetric = z.infer<typeof EvaluationMetricSchema>;
export type EvaluationReport = z.infer<typeof EvaluationReportSchema>;
