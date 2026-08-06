import { runFoundationGoldenEvaluation } from "./foundation-golden-evaluation.js";

const report = runFoundationGoldenEvaluation();
console.log(JSON.stringify(report, null, 2));
if (report.status === "FAIL") process.exitCode = 1;
