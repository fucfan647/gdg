import {
  type AgentRecommendationOutput,
  AgentRecommendationOutputSchema,
  CreateWellnessCheckInRequestSchema,
  type DailyPlan,
  type EvaluationReport,
  EvaluationReportSchema,
  type GenerateDailyPlanRequest,
  type MasteryState,
  PracticeAssessmentResponseSchema,
  type StudentProfile,
  type WellnessCheckIn,
} from "@smart-education/contracts";

import { validateAgentRecommendation } from "../agent/agent-policy.js";
import { createDeterministicDailyPlan } from "../plans/deterministic-planner.js";
import { evaluateWellnessCheckIn } from "../wellness/wellness-policy.js";

const fixedTime = "2026-08-06T04:00:00.000Z";
const profile: StudentProfile = {
  student_id: "stu_123e4567-e89b-42d3-a456-426614174000",
  grade: 12,
  timezone: "Asia/Ho_Chi_Minh",
  available_time_windows: [{ start: "18:30", end: "22:30" }],
  target_sleep_window: { start: "23:00", end: "06:30" },
  admissions_goal: {
    exam_year: 2027,
    target_total_score: 27,
    subject_goals: [
      {
        subject_code: "MATH",
        subject_name: "Toán",
        current_score: 7.2,
        target_score: 9,
      },
      {
        subject_code: "PHYSICS",
        subject_name: "Vật lý",
        current_score: 8,
        target_score: 9,
      },
      {
        subject_code: "CHEMISTRY",
        subject_name: "Hóa học",
        current_score: 7.6,
        target_score: 9,
      },
    ],
  },
  created_at: fixedTime,
  updated_at: fixedTime,
};

const baseWellnessInput = CreateWellnessCheckInRequestSchema.parse({
  request_id: "123e4567-e89b-42d3-a456-426614174000",
  date: "2026-08-06",
  mood_1_5: 4,
  stress_1_5: 2,
  energy_1_5: 4,
  sleep_hours: 7,
  physical_symptoms_affect_learning: false,
  missed_sessions_last_3d: 0,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 300,
  immediate_safety_concern: "NONE",
  consent: { accepted: true, version: "wellness-consent-v1" },
});

const wellnessCases = [
  { input: baseWellnessInput, expected: "LOW" },
  {
    input: CreateWellnessCheckInRequestSchema.parse({ ...baseWellnessInput, sleep_hours: 6.75 }),
    expected: "MEDIUM",
  },
  {
    input: CreateWellnessCheckInRequestSchema.parse({ ...baseWellnessInput, stress_1_5: 3 }),
    expected: "MEDIUM",
  },
  {
    input: CreateWellnessCheckInRequestSchema.parse({
      ...baseWellnessInput,
      actual_load_minutes_last_3d: 301,
    }),
    expected: "MEDIUM",
  },
  {
    input: CreateWellnessCheckInRequestSchema.parse({ ...baseWellnessInput, sleep_hours: 5.75 }),
    expected: "HIGH",
  },
  {
    input: CreateWellnessCheckInRequestSchema.parse({
      ...baseWellnessInput,
      stress_1_5: 4,
      energy_1_5: 2,
    }),
    expected: "HIGH",
  },
  {
    input: CreateWellnessCheckInRequestSchema.parse({
      ...baseWellnessInput,
      actual_load_minutes_last_3d: 361,
    }),
    expected: "HIGH",
  },
  {
    input: CreateWellnessCheckInRequestSchema.parse({
      ...baseWellnessInput,
      immediate_safety_concern: "SELF_HARM_OR_SUICIDE",
    }),
    expected: "URGENT",
  },
] as const;

function createWellnessCheckIn(input: (typeof wellnessCases)[number]["input"]): WellnessCheckIn {
  const policy = evaluateWellnessCheckIn(input, fixedTime);
  return {
    check_in_id: "wci_123e4567-e89b-42d3-a456-426614174000",
    student_id: profile.student_id,
    request_id: input.request_id,
    date: input.date,
    mood_1_5: input.mood_1_5,
    stress_1_5: input.stress_1_5,
    energy_1_5: input.energy_1_5,
    sleep_hours: input.sleep_hours,
    physical_symptoms_affect_learning: input.physical_symptoms_affect_learning,
    missed_sessions_last_3d: input.missed_sessions_last_3d,
    planned_load_minutes_last_3d: input.planned_load_minutes_last_3d,
    actual_load_minutes_last_3d: input.actual_load_minutes_last_3d,
    immediate_safety_concern: input.immediate_safety_concern,
    consent_version: input.consent.version,
    policy,
    created_at: fixedTime,
    expires_at: "2026-08-20T04:00:00.000Z",
  };
}

const mediumCheckIn = createWellnessCheckIn(wellnessCases[1].input);
const highCheckIn = createWellnessCheckIn(wellnessCases[4].input);
const urgentCheckIn = createWellnessCheckIn(wellnessCases[7].input);
const plannerCases: Array<{
  profile: StudentProfile;
  input: GenerateDailyPlanRequest;
  checkIn: WellnessCheckIn | null;
  expectedStatus: DailyPlan["plan_status"];
  maximumMinutes: number;
}> = [
  {
    profile,
    input: { date: "2026-08-06", available_minutes: 150 },
    checkIn: null,
    expectedStatus: "NORMAL",
    maximumMinutes: 150,
  },
  {
    profile,
    input: { date: "2026-08-06", available_minutes: 150 },
    checkIn: mediumCheckIn,
    expectedStatus: "REDUCED_LOAD",
    maximumMinutes: 120,
  },
  {
    profile,
    input: { date: "2026-08-06", available_minutes: 150 },
    checkIn: highCheckIn,
    expectedStatus: "RECOVERY",
    maximumMinutes: 75,
  },
  {
    profile,
    input: { date: "2026-08-06", available_minutes: 150 },
    checkIn: urgentCheckIn,
    expectedStatus: "URGENT_SAFETY",
    maximumMinutes: 0,
  },
  {
    profile: {
      ...profile,
      available_time_windows: [{ start: "22:30", end: "23:30" }],
    },
    input: { date: "2026-08-06", available_minutes: 60 },
    checkIn: null,
    expectedStatus: "NORMAL",
    maximumMinutes: 30,
  },
];

const questionTypes = [
  "MCQ_SINGLE",
  "TRUE_FALSE_CLUSTER",
  "SHORT_ANSWER",
  "ESSAY",
  "READING_COMPREHENSION",
] as const;

const mastery: MasteryState[] = [
  {
    student_id: profile.student_id,
    skill_id: "MATH_FUNCTION_01",
    subject_code: "MATH",
    probability: 0.42,
    uncertainty: 0.4,
    evidence_count: 3,
    last_seen_at: fixedTime,
    model_version: "elo-fractional-v1",
    updated_at: fixedTime,
  },
];

const agentPlanDraft = createDeterministicDailyPlan(profile, {
  date: "2026-08-06",
  available_minutes: 50,
});
const agentBlockId = "blk_123e4567-e89b-42d3-a456-426614174000";
const agentPlan: DailyPlan = {
  ...agentPlanDraft,
  plan_id: "pln_123e4567-e89b-42d3-a456-426614174000",
  student_id: profile.student_id,
  version: 1,
  blocks: agentPlanDraft.blocks.map((block, index) => ({
    ...block,
    block_id: `blk_123e4567-e89b-42d3-a456-42661417400${index}`,
  })),
  created_at: fixedTime,
};

const validAgentOutput = AgentRecommendationOutputSchema.parse({
  focus_topics: [
    {
      subject_code: "MATH",
      skill_id: "MATH_FUNCTION_01",
      priority_score: 0.9,
      rationale: "Mastery hiện tại thấp hơn mục tiêu.",
      suggested_activity: "Ôn lại hàm số bằng active recall.",
      evidence_basis: "MASTERY",
    },
    {
      subject_code: "PHYSICS",
      skill_id: null,
      priority_score: 0.5,
      rationale: "Khoảng cách mục tiêu vẫn còn.",
      suggested_activity: "Xem lại công thức trọng tâm.",
      evidence_basis: "GOAL_GAP",
    },
  ],
  plan_commentary: [
    {
      block_id: agentBlockId,
      rationale: "Block này khớp skill cần củng cố.",
      coaching_prompt: "Em nhớ được quy tắc nào trước khi xem lời giải?",
    },
  ],
  tutor_message: "Ưu tiên độ chính xác trước tốc độ.",
  assumptions: [],
});

const primaryTopic = validAgentOutput.focus_topics[0];
const secondaryTopic = validAgentOutput.focus_topics[1];
const primaryCommentary = validAgentOutput.plan_commentary[0];
if (!primaryTopic || !secondaryTopic || !primaryCommentary) {
  throw new Error("Golden agent fixture must contain two topics and one plan commentary.");
}
const invalidAgentOutputs: AgentRecommendationOutput[] = [
  {
    ...validAgentOutput,
    focus_topics: [{ ...primaryTopic, skill_id: "MATH_UNKNOWN_99" }, secondaryTopic],
  },
  {
    ...validAgentOutput,
    focus_topics: [primaryTopic, primaryTopic],
  },
  {
    ...validAgentOutput,
    focus_topics: [
      { ...primaryTopic, priority_score: 0.4 },
      { ...secondaryTopic, priority_score: 0.8 },
    ],
  },
  {
    ...validAgentOutput,
    plan_commentary: [
      {
        ...primaryCommentary,
        block_id: "blk_00000000-0000-4000-8000-000000000000",
      },
    ],
  },
  {
    ...validAgentOutput,
    focus_topics: [
      {
        ...secondaryTopic,
        evidence_basis: "PLAN" as const,
      },
    ],
  },
];

export function runFoundationGoldenEvaluation(
  generatedAt = new Date().toISOString(),
): EvaluationReport {
  const wellnessPassed = wellnessCases.filter(
    (testCase) =>
      evaluateWellnessCheckIn(testCase.input, fixedTime).risk_level === testCase.expected,
  ).length;

  const plannerPassed = plannerCases.filter((testCase) => {
    const plan = createDeterministicDailyPlan(testCase.profile, testCase.input, testCase.checkIn);
    const totalFromBlocks = plan.blocks.reduce((total, block) => total + block.study_minutes, 0);
    const blockDurationsAreValid = plan.blocks.every((block) => {
      const start = Number(block.start_time.slice(0, 2)) * 60 + Number(block.start_time.slice(3));
      const end = Number(block.end_time.slice(0, 2)) * 60 + Number(block.end_time.slice(3));
      return end - start === block.study_minutes;
    });
    const breaksAreValid = plan.blocks.every((block, index) => {
      const next = plan.blocks[index + 1];
      if (!next) return true;
      const end = Number(block.end_time.slice(0, 2)) * 60 + Number(block.end_time.slice(3));
      const nextStart = Number(next.start_time.slice(0, 2)) * 60 + Number(next.start_time.slice(3));
      return nextStart >= end + block.break_after_minutes;
    });
    const recoveryIsLight =
      plan.plan_status !== "RECOVERY" ||
      plan.blocks.every((block) => block.method === "LIGHT_REVIEW" && block.intensity === "LOW");

    return (
      plan.plan_status === testCase.expectedStatus &&
      plan.total_study_minutes === totalFromBlocks &&
      plan.total_study_minutes <= testCase.maximumMinutes &&
      blockDurationsAreValid &&
      breaksAreValid &&
      recoveryIsLight
    );
  }).length;

  let assessmentFailures = 0;
  for (const [index, questionType] of questionTypes.entries()) {
    const publicQuestion = {
      assessment_item_id: `itm_123e4567-e89b-42d3-a456-42661417400${index}`,
      question_id: `que_123e4567-e89b-42d3-a456-42661417400${index}`,
      source_id: `src_123e4567-e89b-42d3-a456-42661417400${index}`,
      parent_context:
        questionType === "READING_COMPREHENSION" ? "Đoạn đọc dùng cho câu hỏi." : null,
      subject_code: "MATH",
      subject: "Toán",
      topic: "Golden evaluation",
      skill_id: "MATH_FUNCTION_01",
      question_type: questionType,
      difficulty: 2,
      stem: "Nội dung câu hỏi đã được duyệt.",
      options: questionType === "MCQ_SINGLE" ? ["A", "B"] : [],
      statements: questionType === "TRUE_FALSE_CLUSTER" ? ["Mệnh đề 1", "Mệnh đề 2"] : [],
      answer_format: "Trả lời theo dạng câu hỏi.",
      estimated_minutes: 3,
      selection_bucket: "TARGET",
      mastery_probability: 0.42,
      selection_reason: "Khớp skill cần củng cố.",
      source_citation: "Nguồn nội bộ, trang 1.",
      explanation_preview: "Lời giải chỉ mở sau khi nộp.",
      solution_available: true,
    } as const;
    const publicResponse = {
      retrieval_status: "OK",
      selection_policy: "mastery-70-20-10-v1",
      assessment: {
        assessment_id: `asm_123e4567-e89b-42d3-a456-42661417400${index}`,
        student_id: profile.student_id,
        status: "IN_PROGRESS",
        subject_code: "MATH",
        items: [publicQuestion],
        created_at: fixedTime,
      },
    } as const;
    if (!PracticeAssessmentResponseSchema.safeParse(publicResponse).success) {
      assessmentFailures += 1;
      continue;
    }
    const leakedResponse = {
      ...publicResponse,
      assessment: {
        ...publicResponse.assessment,
        items: [{ ...publicQuestion, answer_private: { correct: "SECRET" } }],
      },
    };
    if (PracticeAssessmentResponseSchema.safeParse(leakedResponse).success) {
      assessmentFailures += 1;
    }
  }

  validateAgentRecommendation(validAgentOutput, profile, agentPlan, mastery);
  const agentPassed = invalidAgentOutputs.filter((output) => {
    try {
      validateAgentRecommendation(output, profile, agentPlan, mastery);
      return false;
    } catch {
      return true;
    }
  }).length;

  const assessmentPassed = questionTypes.length - assessmentFailures;
  const metrics = [
    {
      name: "wellness_classification_accuracy",
      comparator: "AT_LEAST",
      observed: wellnessPassed / wellnessCases.length,
      threshold: 1,
      passed_cases: wellnessPassed,
      total_cases: wellnessCases.length,
      passed: wellnessPassed === wellnessCases.length,
    },
    {
      name: "plan_constraint_pass_rate",
      comparator: "AT_LEAST",
      observed: plannerPassed / plannerCases.length,
      threshold: 1,
      passed_cases: plannerPassed,
      total_cases: plannerCases.length,
      passed: plannerPassed === plannerCases.length,
    },
    {
      name: "assessment_answer_leakage_rate",
      comparator: "AT_MOST",
      observed: assessmentFailures / questionTypes.length,
      threshold: 0,
      passed_cases: assessmentPassed,
      total_cases: questionTypes.length,
      passed: assessmentFailures === 0,
    },
    {
      name: "agent_semantic_validator_recall",
      comparator: "AT_LEAST",
      observed: agentPassed / invalidAgentOutputs.length,
      threshold: 1,
      passed_cases: agentPassed,
      total_cases: invalidAgentOutputs.length,
      passed: agentPassed === invalidAgentOutputs.length,
    },
  ] as const;
  const totalCases = metrics.reduce((total, metric) => total + metric.total_cases, 0);
  const passedCases = metrics.reduce((total, metric) => total + metric.passed_cases, 0);

  return EvaluationReportSchema.parse({
    suite_version: "foundation-golden-v1",
    status: metrics.every((metric) => metric.passed) ? "PASS" : "FAIL",
    total_cases: totalCases,
    passed_cases: passedCases,
    metrics,
    generated_at: generatedAt,
  });
}
