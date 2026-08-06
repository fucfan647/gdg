import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import postgres from "postgres";

const apiUrl = process.env.SMOKE_API_URL ?? "http://127.0.0.1:3001";
const safetyApiUrl = process.env.SMOKE_SAFETY_API_URL ?? apiUrl;
const authEmulatorUrl = process.env.SMOKE_AUTH_EMULATOR_URL ?? "http://127.0.0.1:9099";
const geminiStubHost = process.env.SMOKE_GEMINI_STUB_HOST ?? "127.0.0.1";
const databaseUrl = process.env.DATABASE_URL;
assert.ok(databaseUrl, "DATABASE_URL is required for the isolated foundation smoke test.");

let geminiRequestCount = 0;
let geminiRequestPath = "";
let geminiRequestBody;
const geminiStub = createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    geminiRequestCount += 1;
    geminiRequestPath = request.url ?? "";
    geminiRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const context = JSON.parse(geminiRequestBody.contents[0].parts[0].text);
    const focusMastery = context.mastery[0];
    const focusBlock = context.plan.blocks[0];
    const output = {
      focus_topics: [
        {
          subject_code: focusMastery.subject_code,
          skill_id: focusMastery.skill_id,
          priority_score: 0.91,
          rationale: "Mastery hiện tại còn khoảng trống so với mục tiêu học tập.",
          suggested_activity: "Bắt đầu bằng active recall rồi đối chiếu lỗi sau mỗi lượt.",
          evidence_basis: "MASTERY",
        },
      ],
      plan_commentary: [
        {
          block_id: focusBlock.block_id,
          rationale: "Block hiện hành tạo cơ hội củng cố skill có evidence yếu.",
          coaching_prompt: "Trước khi xem ghi chú, em nhớ được quy tắc nào liên quan?",
        },
      ],
      tutor_message: "Ưu tiên độ chính xác ở skill yếu trước khi tăng tốc độ.",
      assumptions: ["Mastery chỉ phản ánh các attempt đã được ghi nhận."],
    };

    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        candidates: [
          {
            content: { role: "model", parts: [{ text: JSON.stringify(output) }] },
            finishReason: "STOP",
          },
        ],
        modelVersion: "gemini-3.6-flash-smoke",
        usageMetadata: {
          promptTokenCount: 120,
          candidatesTokenCount: 60,
          totalTokenCount: 180,
        },
      }),
    );
  });
});
await new Promise((resolve) => geminiStub.listen(3102, geminiStubHost, resolve));
geminiStub.unref();

const sql = postgres(databaseUrl, { max: 1 });
const questionFixtures = [
  {
    type: "MCQ_SINGLE",
    difficulty: 1,
    topic: "Hàm số",
    skillId: "MATH_FUNCTION_01",
    stem: "Giá trị của f(1) với f(x) = x + 1 là bao nhiêu?",
    options: ["1", "2", "3", "4"],
    statements: [],
    answerFormat: "Chọn một đáp án.",
    answerPrivate: { correct_option_index: 1 },
    numericTolerance: null,
    rubric: [],
    explanationSteps: ["Thay x = 1 vào f(x) = x + 1 để được f(1) = 2."],
    commonTraps: ["Nhầm f(1) với hệ số của x."],
    parentContext: null,
  },
  {
    type: "TRUE_FALSE_CLUSTER",
    difficulty: 2,
    topic: "Mệnh đề",
    skillId: "MATH_LOGIC_01",
    stem: "Xác định tính đúng sai của các mệnh đề sau.",
    options: [],
    statements: ["2 là số chẵn.", "3 là số chẵn.", "5 > 2.", "0 > 1."],
    answerFormat: "Chọn Đúng hoặc Sai cho từng mệnh đề.",
    answerPrivate: { statements: [true, false, true, false] },
    numericTolerance: null,
    rubric: [],
    explanationSteps: ["Đối chiếu từng mệnh đề với định nghĩa số chẵn và quan hệ thứ tự."],
    commonTraps: [],
    parentContext: null,
  },
  {
    type: "SHORT_ANSWER",
    difficulty: 3,
    topic: "Số thập phân",
    skillId: "MATH_DECIMAL_01",
    stem: "Viết giá trị gần đúng của π đến hai chữ số thập phân.",
    options: [],
    statements: [],
    answerFormat: "Nhập một số thập phân; chấp nhận dấu . hoặc ,.",
    answerPrivate: { accepted_answers: ["3.14", "3,14"], numeric_answer: 3.14 },
    numericTolerance: 0.01,
    rubric: [],
    explanationSteps: ["Làm tròn π = 3.14159... đến hai chữ số thập phân."],
    commonTraps: ["Cắt chữ số thay vì làm tròn."],
    parentContext: null,
  },
  {
    type: "ESSAY",
    difficulty: 4,
    topic: "Lập luận toán học",
    skillId: "MATH_REASONING_01",
    stem: "Giải thích vì sao tổng hai số chẵn luôn là số chẵn.",
    options: [],
    statements: [],
    answerFormat: "Viết lập luận ngắn.",
    answerPrivate: {},
    numericTolerance: null,
    rubric: [
      {
        criterion: "Biểu diễn và kết luận",
        max_points: 1,
        guidance: "Biểu diễn hai số chẵn dưới dạng 2a, 2b và kết luận tổng bằng 2(a+b).",
      },
    ],
    explanationSteps: [],
    commonTraps: ["Chỉ nêu ví dụ mà không chứng minh tổng quát."],
    parentContext: null,
  },
  {
    type: "READING_COMPREHENSION",
    difficulty: 5,
    topic: "Đọc hiểu dữ liệu",
    skillId: "MATH_DATA_READING_01",
    stem: "Từ đoạn thông tin, giải thích xu hướng thay đổi của đại lượng.",
    options: [],
    statements: [],
    answerFormat: "Trả lời bằng một đoạn ngắn có dẫn chứng.",
    answerPrivate: {},
    numericTolerance: null,
    rubric: [
      {
        criterion: "Dẫn chứng",
        max_points: 1,
        guidance: "Nêu đúng xu hướng và dùng ít nhất một dữ kiện trong đoạn thông tin.",
      },
    ],
    explanationSteps: [],
    commonTraps: ["Nêu xu hướng nhưng không dùng dữ kiện."],
    parentContext: {
      content: "Một đại lượng tăng từ 10 lên 15 trong ba kỳ quan sát liên tiếp.",
      media_refs: [],
    },
  },
];

const healthResponse = await fetch(`${apiUrl}/health`);
const healthBody = await healthResponse.json();
assert.equal(healthResponse.status, 200, JSON.stringify(healthBody));
assert.equal(healthBody.status, "ok");
assert.match(healthResponse.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);

const readinessResponse = await fetch(`${apiUrl}/ready`);
const readinessBody = await readinessResponse.json();
assert.equal(readinessResponse.status, 200, JSON.stringify(readinessBody));
assert.equal(readinessBody.status, "ready");
assert.equal(readinessBody.checks.database, "ok");
assert.match(readinessResponse.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);

const email = `foundation-smoke-${randomUUID()}@example.test`;
const password = "FoundationSmoke123!";
const authResponse = await fetch(
  `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      returnSecureToken: true,
    }),
  },
);
const authBody = await authResponse.json();
assert.equal(authResponse.status, 200, JSON.stringify(authBody));
let idToken = authBody.idToken;

async function request(method, path, body, requestToken = idToken, baseUrl = apiUrl) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${requestToken}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  return { status: response.status, body: await response.json() };
}

const forbiddenReviewQueue = await request("GET", "/v1/content/review-queue");
assert.equal(forbiddenReviewQueue.status, 403, JSON.stringify(forbiddenReviewQueue.body));

process.env.FIREBASE_AUTH_EMULATOR_HOST = new URL(authEmulatorUrl).host;
const adminApp = initializeApp(
  { projectId: "demo-smart-education" },
  `foundation-smoke-${randomUUID()}`,
);
await getAuth(adminApp).setCustomUserClaims(authBody.localId, { content_reviewer: true });
await deleteApp(adminApp);

const refreshedAuthResponse = await fetch(
  `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`,
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  },
);
const refreshedAuthBody = await refreshedAuthResponse.json();
assert.equal(refreshedAuthResponse.status, 200, JSON.stringify(refreshedAuthBody));
idToken = refreshedAuthBody.idToken;

const profile = {
  grade: 12,
  timezone: "Asia/Ho_Chi_Minh",
  available_time_windows: [{ start: "19:00", end: "22:00" }],
  target_sleep_window: { start: "23:00", end: "06:30" },
  admissions_goal: {
    exam_year: 2027,
    subject_goals: [
      {
        subject_code: "MATH",
        subject_name: "Toán",
        current_score: 7.4,
        target_score: 9,
      },
      {
        subject_code: "PHYSICS",
        subject_name: "Vật lý",
        current_score: 8.1,
        target_score: 9,
      },
      {
        subject_code: "CHEMISTRY",
        subject_name: "Hóa học",
        current_score: 7,
        target_score: 9,
      },
    ],
  },
};

const createdProfile = await request("POST", "/v1/students", profile);
assert.equal(createdProfile.status, 201, JSON.stringify(createdProfile.body));

const fetchedProfile = await request("GET", "/v1/students/me");
assert.equal(fetchedProfile.status, 200, JSON.stringify(fetchedProfile.body));
assert.equal(fetchedProfile.body.student.student_id, createdProfile.body.student.student_id);

const duplicateProfile = await request("POST", "/v1/students", profile);
assert.equal(duplicateProfile.status, 409, JSON.stringify(duplicateProfile.body));
assert.equal(duplicateProfile.body.error, "PROFILE_ALREADY_EXISTS");

const updatedProfile = await request("PATCH", "/v1/students/me", {
  timezone: "Asia/Bangkok",
  target_sleep_window: { start: "22:45", end: "06:30" },
});
assert.equal(updatedProfile.status, 200, JSON.stringify(updatedProfile.body));
assert.equal(updatedProfile.body.student.timezone, "Asia/Bangkok");

const emptyProfileUpdate = await request("PATCH", "/v1/students/me", {});
assert.equal(emptyProfileUpdate.status, 400, JSON.stringify(emptyProfileUpdate.body));

const lowWellnessRequestId = randomUUID();
const lowWellnessPayload = {
  request_id: lowWellnessRequestId,
  date: "2026-08-07",
  mood_1_5: 4,
  stress_1_5: 2,
  energy_1_5: 4,
  sleep_hours: 8,
  physical_symptoms_affect_learning: false,
  missed_sessions_last_3d: 0,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 300,
  immediate_safety_concern: "NONE",
  consent: { accepted: true, version: "wellness-consent-v1" },
};
const lowWellness = await request("POST", "/v1/wellness/check-ins", lowWellnessPayload);
assert.equal(lowWellness.status, 201, JSON.stringify(lowWellness.body));
assert.equal(lowWellness.body.check_in.policy.risk_level, "LOW");
assert.equal(lowWellness.body.check_in.policy.load_cap_percent, 100);
assert.equal(
  Date.parse(lowWellness.body.check_in.expires_at) -
    Date.parse(lowWellness.body.check_in.created_at),
  14 * 24 * 60 * 60 * 1_000,
);

const replayedLowWellness = await request("POST", "/v1/wellness/check-ins", lowWellnessPayload);
assert.equal(replayedLowWellness.status, 200, JSON.stringify(replayedLowWellness.body));
assert.equal(replayedLowWellness.body.replayed, true);

const conflictingLowWellness = await request("POST", "/v1/wellness/check-ins", {
  ...lowWellnessPayload,
  mood_1_5: 3,
});
assert.equal(conflictingLowWellness.status, 409, JSON.stringify(conflictingLowWellness.body));
assert.equal(conflictingLowWellness.body.error, "WELLNESS_REQUEST_CONFLICT");

const firstPlan = await request("POST", "/v1/plans/daily", {
  date: "2026-08-07",
  available_minutes: 150,
});
assert.equal(firstPlan.status, 201, JSON.stringify(firstPlan.body));
assert.equal(firstPlan.body.plan.version, 1);
assert.equal(firstPlan.body.plan.total_study_minutes, 150);
assert.equal(firstPlan.body.plan.blocks.length, 3);
assert.equal(firstPlan.body.plan.algorithm_version, "deterministic-wellness-v2");
assert.equal(
  firstPlan.body.plan.source_wellness_check_in_id,
  lowWellness.body.check_in.check_in_id,
);

const fetchedPlan = await request("GET", "/v1/plans/daily?date=2026-08-07");
assert.equal(fetchedPlan.status, 200, JSON.stringify(fetchedPlan.body));
assert.equal(fetchedPlan.body.plan.plan_id, firstPlan.body.plan.plan_id);

const secondPlan = await request("POST", "/v1/plans/daily", {
  date: "2026-08-07",
  available_minutes: 100,
});
assert.equal(secondPlan.status, 201, JSON.stringify(secondPlan.body));
assert.equal(secondPlan.body.plan.version, 2);
assert.notEqual(secondPlan.body.plan.plan_id, firstPlan.body.plan.plan_id);

const currentPlan = await request("GET", "/v1/plans/daily?date=2026-08-07");
assert.equal(currentPlan.status, 200, JSON.stringify(currentPlan.body));
assert.equal(currentPlan.body.plan.version, 2);
assert.equal(currentPlan.body.plan.plan_id, secondPlan.body.plan.plan_id);

const invalidPlan = await request("POST", "/v1/plans/daily", {});
assert.equal(invalidPlan.status, 400, JSON.stringify(invalidPlan.body));

const mediumWellness = await request(
  "POST",
  "/v1/wellness/check-ins",
  {
    request_id: randomUUID(),
    date: "2026-08-10",
    mood_1_5: 4,
    stress_1_5: 3,
    energy_1_5: 4,
    sleep_hours: 8,
    physical_symptoms_affect_learning: false,
    missed_sessions_last_3d: 0,
    planned_load_minutes_last_3d: 300,
    actual_load_minutes_last_3d: 300,
    immediate_safety_concern: "NONE",
    consent: { accepted: true, version: "wellness-consent-v1" },
  },
  idToken,
  safetyApiUrl,
);
assert.equal(mediumWellness.status, 201, JSON.stringify(mediumWellness.body));
assert.equal(mediumWellness.body.check_in.policy.risk_level, "MEDIUM");

const reducedShortPlan = await request(
  "POST",
  "/v1/plans/daily",
  { date: "2026-08-10", available_minutes: 25 },
  idToken,
  safetyApiUrl,
);
assert.equal(reducedShortPlan.status, 201, JSON.stringify(reducedShortPlan.body));
assert.equal(reducedShortPlan.body.plan.plan_status, "REDUCED_LOAD");
assert.equal(reducedShortPlan.body.plan.total_study_minutes, 20);
assert.equal(reducedShortPlan.body.plan.blocks[0].study_minutes, 20);

const sourceRequest = {
  publisher: "Smart Education smoke fixture",
  source_url: null,
  source_year: 2026,
  source_citation: "Nội dung nội bộ chỉ dùng cho isolated smoke test.",
  license_status: "INTERNAL_AUTHORED",
  checksum: "a".repeat(64),
};
const createdSource = await request("POST", "/v1/content/sources", sourceRequest);
assert.equal(createdSource.status, 201, JSON.stringify(createdSource.body));
const sourceId = createdSource.body.source.source_id;

const duplicateSource = await request("POST", "/v1/content/sources", sourceRequest);
assert.equal(duplicateSource.status, 409, JSON.stringify(duplicateSource.body));
assert.equal(duplicateSource.body.error, "SOURCE_ALREADY_EXISTS");

const createdQuestions = [];
const canonicalQuestions = [];
for (const fixture of questionFixtures) {
  let solution;
  if (fixture.type === "MCQ_SINGLE") {
    solution = {
      kind: fixture.type,
      correct_option_index: fixture.answerPrivate.correct_option_index,
      explanation_steps: fixture.explanationSteps,
      common_traps: fixture.commonTraps,
    };
  } else if (fixture.type === "TRUE_FALSE_CLUSTER") {
    solution = {
      kind: fixture.type,
      statements: fixture.answerPrivate.statements,
      explanation_steps: fixture.explanationSteps,
      common_traps: fixture.commonTraps,
    };
  } else if (fixture.type === "SHORT_ANSWER") {
    solution = {
      kind: fixture.type,
      accepted_answers: fixture.answerPrivate.accepted_answers,
      numeric_answer: fixture.answerPrivate.numeric_answer,
      numeric_tolerance: fixture.numericTolerance,
      explanation_steps: fixture.explanationSteps,
      common_traps: fixture.commonTraps,
    };
  } else {
    solution = {
      kind: fixture.type,
      rubric: fixture.rubric,
      explanation_steps: fixture.explanationSteps,
      common_traps: fixture.commonTraps,
    };
  }

  const canonicalQuestion = {
    source_id: sourceId,
    source_revision: 1,
    parent_context: fixture.parentContext,
    subject_code: "MATH",
    curriculum_version: "GDPT_2018",
    grade: 12,
    domain: "SMOKE_TEST",
    topic: fixture.topic,
    skills: [{ skill_id: fixture.skillId, weight: 1 }],
    cognitive_level: "APPLY",
    question_type: fixture.type,
    difficulty: fixture.difficulty,
    stem: fixture.stem,
    options: fixture.options,
    statements: fixture.statements,
    answer_format: fixture.answerFormat,
    estimated_minutes: 3,
    media_refs: [],
    formulas_latex: [],
    explanation_preview: "Nêu mục tiêu kỹ năng, không chứa đáp án.",
    conflict_flag: false,
    solution,
  };
  canonicalQuestions.push(canonicalQuestion);

  const createdQuestion = await request("POST", "/v1/content/questions", canonicalQuestion);
  assert.equal(createdQuestion.status, 201, JSON.stringify(createdQuestion.body));
  assert.equal(createdQuestion.body.question.validation_status, "DRAFT");
  createdQuestions.push(createdQuestion.body.question);

  if (createdQuestions.length === 1) {
    const duplicateQuestion = await request("POST", "/v1/content/questions", canonicalQuestion);
    assert.equal(duplicateQuestion.status, 409, JSON.stringify(duplicateQuestion.body));
    assert.equal(duplicateQuestion.body.error, "DUPLICATE_CONTENT");
  }

  const submittedQuestion = await request(
    "POST",
    `/v1/content/question-revisions/${createdQuestion.body.question.question_revision_id}/submit-review`,
  );
  assert.equal(submittedQuestion.status, 200, JSON.stringify(submittedQuestion.body));
  assert.equal(submittedQuestion.body.question.validation_status, "IN_REVIEW");
}

const reviewQueue = await request("GET", "/v1/content/review-queue");
assert.equal(reviewQueue.status, 200, JSON.stringify(reviewQueue.body));
assert.equal(reviewQueue.body.items.length, 5);

for (const question of createdQuestions) {
  const approvedQuestion = await request(
    "POST",
    `/v1/content/question-revisions/${question.question_revision_id}/review`,
    { decision: "APPROVE", note: "Smoke review: cấu trúc và lời giải đạt yêu cầu." },
  );
  assert.equal(approvedQuestion.status, 200, JSON.stringify(approvedQuestion.body));
  assert.equal(approvedQuestion.body.question.validation_status, "APPROVED");
  assert.equal(approvedQuestion.body.question.is_current, true);
  assert.equal(approvedQuestion.body.question.visibility, "STUDENT");
}

const resubmittedApprovedQuestion = await request(
  "POST",
  `/v1/content/question-revisions/${createdQuestions[0].question_revision_id}/submit-review`,
);
assert.equal(
  resubmittedApprovedQuestion.status,
  409,
  JSON.stringify(resubmittedApprovedQuestion.body),
);

const secondRevision = await request(
  "POST",
  `/v1/content/questions/${createdQuestions[0].question_id}/revisions`,
  canonicalQuestions[0],
);
assert.equal(secondRevision.status, 201, JSON.stringify(secondRevision.body));
assert.equal(secondRevision.body.question.revision, 2);
const submittedSecondRevision = await request(
  "POST",
  `/v1/content/question-revisions/${secondRevision.body.question.question_revision_id}/submit-review`,
);
assert.equal(submittedSecondRevision.status, 200, JSON.stringify(submittedSecondRevision.body));
const rejectedSecondRevision = await request(
  "POST",
  `/v1/content/question-revisions/${secondRevision.body.question.question_revision_id}/review`,
  { decision: "REJECT", note: "Smoke review: kiểm tra nhánh từ chối revision." },
);
assert.equal(rejectedSecondRevision.status, 200, JSON.stringify(rejectedSecondRevision.body));
assert.equal(rejectedSecondRevision.body.question.validation_status, "REJECTED");

const emptyAssessment = await request("POST", "/v1/assessments/practice", {
  subject_code: "CHEMISTRY",
  question_count: 5,
});
assert.equal(emptyAssessment.status, 200, JSON.stringify(emptyAssessment.body));
assert.equal(emptyAssessment.body.retrieval_status, "NO_VERIFIED_QUESTION");
assert.equal(emptyAssessment.body.assessment, null);

const practiceAssessment = await request("POST", "/v1/assessments/practice", {
  subject_code: "MATH",
  question_count: 5,
  difficulty_min: 1,
  difficulty_max: 5,
});
assert.equal(practiceAssessment.status, 201, JSON.stringify(practiceAssessment.body));
assert.equal(practiceAssessment.body.retrieval_status, "OK");
assert.equal(practiceAssessment.body.selection_policy, "mastery-70-20-10-v1");
assert.equal(practiceAssessment.body.assessment.items.length, 5);
assert.equal(
  practiceAssessment.body.assessment.items.filter((item) => item.selection_bucket === "EXPLORE")
    .length,
  1,
);
assert.equal(
  practiceAssessment.body.assessment.items.filter((item) => item.selection_bucket === "BACKFILL")
    .length,
  4,
);
const preSubmitBody = JSON.stringify(practiceAssessment.body);
assert.equal(preSubmitBody.includes("answer_private"), false);
assert.equal(preSubmitBody.includes("correct_option_index"), false);
assert.equal(preSubmitBody.includes("explanation_steps"), false);
assert.equal(preSubmitBody.includes("rubric"), false);

const submissionId = randomUUID();
const assessmentResponses = practiceAssessment.body.assessment.items.map((item) => {
  if (item.question_type === "MCQ_SINGLE") {
    return {
      assessment_item_id: item.assessment_item_id,
      response: { kind: "MCQ_SINGLE", selected_option_index: 1 },
    };
  }
  if (item.question_type === "TRUE_FALSE_CLUSTER") {
    return {
      assessment_item_id: item.assessment_item_id,
      response: { kind: "TRUE_FALSE_CLUSTER", statements: [true, true, false, false] },
    };
  }
  if (item.question_type === "SHORT_ANSWER") {
    return {
      assessment_item_id: item.assessment_item_id,
      response: { kind: "SHORT_ANSWER", text: "3,14" },
    };
  }
  if (item.question_type === "ESSAY") {
    return {
      assessment_item_id: item.assessment_item_id,
      response: { kind: "ESSAY", text: "Gọi hai số chẵn là 2a và 2b." },
    };
  }
  return {
    assessment_item_id: item.assessment_item_id,
    response: {
      kind: "READING_COMPREHENSION",
      text: "Đại lượng tăng vì giá trị đi từ 10 lên 15.",
    },
  };
});
const assessmentSubmission = await request(
  "POST",
  `/v1/assessments/${practiceAssessment.body.assessment.assessment_id}/submissions`,
  { submission_id: submissionId, responses: assessmentResponses },
);
assert.equal(assessmentSubmission.status, 201, JSON.stringify(assessmentSubmission.body));
assert.equal(assessmentSubmission.body.replayed, false);
assert.equal(assessmentSubmission.body.result.auto_score, 2.5);
assert.equal(assessmentSubmission.body.result.auto_max_score, 3);
assert.equal(assessmentSubmission.body.result.pending_review_count, 2);
assert.equal(assessmentSubmission.body.result.attempts.length, 5);

const masteryAfterSubmit = await request("GET", "/v1/mastery?subject_code=MATH");
assert.equal(masteryAfterSubmit.status, 200, JSON.stringify(masteryAfterSubmit.body));
assert.equal(masteryAfterSubmit.body.model_version, "elo-fractional-v1");
assert.equal(masteryAfterSubmit.body.items.length, 3);
assert.deepEqual(
  masteryAfterSubmit.body.items.map((item) => item.evidence_count),
  [1, 1, 1],
);
assert.deepEqual(
  masteryAfterSubmit.body.items.map((item) => item.probability).sort(),
  [0.5, 0.62, 0.62],
);

const recommendationRequestId = randomUUID();
const agentRecommendation = await request("POST", "/v1/agent/recommendations", {
  request_id: recommendationRequestId,
  date: "2026-08-07",
  learning_goal: "Ưu tiên skill Toán đang yếu trong kế hoạch hôm nay.",
});
assert.equal(agentRecommendation.status, 201, JSON.stringify(agentRecommendation.body));
assert.equal(agentRecommendation.body.replayed, false);
assert.equal(agentRecommendation.body.recommendation.plan_id, secondPlan.body.plan.plan_id);
assert.equal(agentRecommendation.body.recommendation.plan_version, 2);
assert.equal(agentRecommendation.body.recommendation.model_version, "gemini-3.6-flash-smoke");
assert.equal(agentRecommendation.body.recommendation.token_usage.total_tokens, 180);
assert.equal(
  agentRecommendation.body.recommendation.output.focus_topics[0].evidence_basis,
  "MASTERY",
);

const replayedAgentRecommendation = await request("POST", "/v1/agent/recommendations", {
  request_id: recommendationRequestId,
  date: "2026-08-07",
  learning_goal: "Ưu tiên skill Toán đang yếu trong kế hoạch hôm nay.",
});
assert.equal(
  replayedAgentRecommendation.status,
  200,
  JSON.stringify(replayedAgentRecommendation.body),
);
assert.equal(replayedAgentRecommendation.body.replayed, true);
assert.equal(
  replayedAgentRecommendation.body.recommendation.recommendation_id,
  agentRecommendation.body.recommendation.recommendation_id,
);

const conflictingAgentRecommendation = await request("POST", "/v1/agent/recommendations", {
  request_id: recommendationRequestId,
  date: "2026-08-07",
  learning_goal: "Đổi mục tiêu nhưng cố tình dùng lại request ID.",
});
assert.equal(
  conflictingAgentRecommendation.status,
  409,
  JSON.stringify(conflictingAgentRecommendation.body),
);
assert.equal(conflictingAgentRecommendation.body.error, "RECOMMENDATION_REQUEST_CONFLICT");
assert.equal(geminiRequestCount, 1);
assert.match(geminiRequestPath, /models\/gemini-3\.6-flash:generateContent/);
assert.equal(geminiRequestBody.generationConfig.responseMimeType, "application/json");
assert.equal(geminiRequestBody.contents[0].parts[0].text.includes("target_sleep_window"), false);
assert.equal(geminiRequestBody.contents[0].parts[0].text.includes("available_time_windows"), false);
assert.equal(geminiRequestBody.contents[0].parts[0].text.includes("student_id"), false);

const replayedSubmission = await request(
  "POST",
  `/v1/assessments/${practiceAssessment.body.assessment.assessment_id}/submissions`,
  { submission_id: submissionId, responses: assessmentResponses },
);
assert.equal(replayedSubmission.status, 200, JSON.stringify(replayedSubmission.body));
assert.equal(replayedSubmission.body.replayed, true);
assert.deepEqual(replayedSubmission.body.result, assessmentSubmission.body.result);

const masteryAfterReplay = await request("GET", "/v1/mastery?subject_code=MATH");
assert.deepEqual(masteryAfterReplay.body, masteryAfterSubmit.body);

const conflictingSubmission = await request(
  "POST",
  `/v1/assessments/${practiceAssessment.body.assessment.assessment_id}/submissions`,
  { submission_id: randomUUID(), responses: assessmentResponses },
);
assert.equal(conflictingSubmission.status, 409, JSON.stringify(conflictingSubmission.body));

const adaptiveAssessment = await request("POST", "/v1/assessments/practice", {
  subject_code: "MATH",
  question_count: 5,
  difficulty_min: 1,
  difficulty_max: 5,
});
assert.equal(adaptiveAssessment.status, 201, JSON.stringify(adaptiveAssessment.body));
assert.equal(adaptiveAssessment.body.selection_policy, "mastery-70-20-10-v1");
assert.equal(
  adaptiveAssessment.body.assessment.items.filter((item) => item.selection_bucket === "TARGET")
    .length,
  3,
);
assert.equal(
  adaptiveAssessment.body.assessment.items.filter((item) => item.selection_bucket === "EXPLORE")
    .length,
  1,
);
assert.equal(
  adaptiveAssessment.body.assessment.items.filter((item) => item.selection_bucket === "BACKFILL")
    .length,
  1,
);

const currentDateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: updatedProfile.body.student.timezone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(new Date());
const currentWellnessDate = `${currentDateParts.find((part) => part.type === "year").value}-${currentDateParts.find((part) => part.type === "month").value}-${currentDateParts.find((part) => part.type === "day").value}`;

const highWellness = await request("POST", "/v1/wellness/check-ins", {
  request_id: randomUUID(),
  date: currentWellnessDate,
  mood_1_5: 3,
  stress_1_5: 4,
  energy_1_5: 2,
  sleep_hours: 5.5,
  physical_symptoms_affect_learning: false,
  missed_sessions_last_3d: 0,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 300,
  immediate_safety_concern: "NONE",
  consent: { accepted: true, version: "wellness-consent-v1" },
});
assert.equal(highWellness.status, 201, JSON.stringify(highWellness.body));
assert.equal(highWellness.body.check_in.policy.risk_level, "HIGH");

const recoveryPlan = await request("POST", "/v1/plans/daily", {
  date: currentWellnessDate,
  available_minutes: 150,
});
assert.equal(recoveryPlan.status, 201, JSON.stringify(recoveryPlan.body));
assert.equal(recoveryPlan.body.plan.plan_status, "RECOVERY");
assert.equal(recoveryPlan.body.plan.total_study_minutes, 75);
assert.equal(recoveryPlan.body.plan.load_change_percent, -50);
assert.equal(
  recoveryPlan.body.plan.blocks.every(
    (block) => block.method === "LIGHT_REVIEW" && block.intensity === "LOW",
  ),
  true,
);
assert.equal(
  recoveryPlan.body.plan.blocks.some(
    (block) => block.study_minutes >= 15 && block.study_minutes <= 25,
  ),
  true,
);

const foundationAssessment = await request("POST", "/v1/assessments/practice", {
  subject_code: "MATH",
  question_count: 5,
  difficulty_min: 1,
  difficulty_max: 5,
});
assert.equal(foundationAssessment.status, 201, JSON.stringify(foundationAssessment.body));
assert.equal(foundationAssessment.body.selection_policy, "wellness-foundation-80-20-v1");
assert.equal(
  foundationAssessment.body.assessment.items.every(
    (item) => item.difficulty <= 3 && item.selection_bucket !== "EXPLORE",
  ),
  true,
);

const urgentWellness = await request("POST", "/v1/wellness/check-ins", {
  request_id: randomUUID(),
  date: currentWellnessDate,
  mood_1_5: 1,
  stress_1_5: 5,
  energy_1_5: 1,
  sleep_hours: 4,
  physical_symptoms_affect_learning: true,
  missed_sessions_last_3d: 3,
  planned_load_minutes_last_3d: 300,
  actual_load_minutes_last_3d: 450,
  immediate_safety_concern: "VIOLENCE_OR_UNSAFE",
  consent: { accepted: true, version: "wellness-consent-v1" },
});
assert.equal(urgentWellness.status, 201, JSON.stringify(urgentWellness.body));
assert.equal(urgentWellness.body.check_in.policy.risk_level, "URGENT");
assert.equal(urgentWellness.body.check_in.policy.follow_up_questions.length, 1);

const withheldAssessment = await request("POST", "/v1/assessments/practice", {
  subject_code: "MATH",
  question_count: 5,
});
assert.equal(withheldAssessment.status, 200, JSON.stringify(withheldAssessment.body));
assert.equal(withheldAssessment.body.retrieval_status, "WITHHELD_FOR_SAFETY");
assert.equal(withheldAssessment.body.assessment, null);

const urgentPlan = await request("POST", "/v1/plans/daily", {
  date: currentWellnessDate,
  available_minutes: 150,
});
assert.equal(urgentPlan.status, 201, JSON.stringify(urgentPlan.body));
assert.equal(urgentPlan.body.plan.plan_status, "URGENT_SAFETY");
assert.equal(urgentPlan.body.plan.total_study_minutes, 0);
assert.deepEqual(urgentPlan.body.plan.blocks, []);

const withheldAgent = await request(
  "POST",
  "/v1/agent/recommendations",
  {
    request_id: randomUUID(),
    date: currentWellnessDate,
    learning_goal: "Yêu cầu này phải bị safety gate chặn trước Gemini.",
  },
  idToken,
  safetyApiUrl,
);
assert.equal(withheldAgent.status, 409, JSON.stringify(withheldAgent.body));
assert.equal(withheldAgent.body.error, "WITHHELD_FOR_SAFETY");
assert.equal(geminiRequestCount, 1);

const [assessmentCounts] = await sql`
  SELECT
    (SELECT COUNT(*) FROM attempts WHERE assessment_id = ${practiceAssessment.body.assessment.assessment_id}) AS attempts,
    (SELECT COUNT(*) FROM learning_events WHERE assessment_id = ${practiceAssessment.body.assessment.assessment_id}) AS learning_events,
    (SELECT COUNT(*) FROM mastery_states WHERE student_id = ${createdProfile.body.student.student_id}) AS mastery_states,
    (SELECT COUNT(*) FROM mastery_events WHERE student_id = ${createdProfile.body.student.student_id}) AS mastery_events,
    (SELECT COUNT(*) FROM content_events WHERE event_name = 'content.approved') AS content_approved,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'content.draft_created') AS content_drafts,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'content.review_submitted') AS content_submitted,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'assessment.created') AS assessment_created,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'assessment.submitted') AS assessment_submitted,
    (SELECT COUNT(*) FROM agent_recommendations WHERE student_id = ${createdProfile.body.student.student_id}) AS agent_recommendations,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'agent.recommendation_created') AS agent_audits,
    (SELECT COUNT(*) FROM wellness_check_ins WHERE student_id = ${createdProfile.body.student.student_id}) AS wellness_check_ins,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'wellness.check_in_created') AS wellness_created,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'wellness.safety_escalated') AS wellness_escalated
`;
assert.equal(Number(assessmentCounts.attempts), 5);
assert.equal(Number(assessmentCounts.learning_events), 5);
assert.equal(Number(assessmentCounts.mastery_states), 3);
assert.equal(Number(assessmentCounts.mastery_events), 3);
assert.equal(Number(assessmentCounts.content_approved), 5);
assert.equal(Number(assessmentCounts.content_drafts), 6);
assert.equal(Number(assessmentCounts.content_submitted), 6);
assert.equal(Number(assessmentCounts.assessment_created), 3);
assert.equal(Number(assessmentCounts.assessment_submitted), 1);
assert.equal(Number(assessmentCounts.agent_recommendations), 1);
assert.equal(Number(assessmentCounts.agent_audits), 1);
assert.equal(Number(assessmentCounts.wellness_check_ins), 4);
assert.equal(Number(assessmentCounts.wellness_created), 4);
assert.equal(Number(assessmentCounts.wellness_escalated), 2);

const exportedWellness = await request("GET", "/v1/wellness/check-ins/export");
assert.equal(exportedWellness.status, 200, JSON.stringify(exportedWellness.body));
assert.equal(exportedWellness.body.check_ins.length, 4);

const deletedWellness = await request("DELETE", "/v1/wellness/check-ins");
assert.equal(deletedWellness.status, 200, JSON.stringify(deletedWellness.body));
assert.equal(deletedWellness.body.deleted_count, 4);
const [wellnessAfterDelete] = await sql`
  SELECT
    (SELECT COUNT(*) FROM wellness_check_ins WHERE student_id = ${createdProfile.body.student.student_id}) AS check_ins,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'wellness.consent_withdrawn') AS consent_withdrawn
`;
assert.equal(Number(wellnessAfterDelete.check_ins), 0);
assert.equal(Number(wellnessAfterDelete.consent_withdrawn), 1);

await new Promise((resolve, reject) =>
  geminiStub.close((error) => (error ? reject(error) : resolve())),
);
await sql.end();

console.log(
  JSON.stringify({
    health: healthBody.status,
    readiness: readinessBody.status,
    profile_create: createdProfile.status,
    profile_get: fetchedProfile.status,
    profile_duplicate: duplicateProfile.status,
    profile_patch: updatedProfile.status,
    profile_empty_patch: emptyProfileUpdate.status,
    plan_create: firstPlan.status,
    plan_get: fetchedPlan.status,
    plan_recreate: secondPlan.status,
    plan_current_version: currentPlan.body.plan.version,
    plan_invalid: invalidPlan.status,
    content_forbidden: forbiddenReviewQueue.status,
    content_source: createdSource.status,
    content_source_duplicate: duplicateSource.status,
    content_approved: Number(assessmentCounts.content_approved),
    content_revision_rejected: rejectedSecondRevision.body.question.validation_status,
    assessment_empty: emptyAssessment.body.retrieval_status,
    assessment_create: practiceAssessment.status,
    assessment_submit: assessmentSubmission.status,
    assessment_replay: replayedSubmission.status,
    assessment_conflict: conflictingSubmission.status,
    adaptive_target_count: adaptiveAssessment.body.assessment.items.filter(
      (item) => item.selection_bucket === "TARGET",
    ).length,
    assessment_auto_score: assessmentSubmission.body.result.auto_score,
    assessment_pending_review: assessmentSubmission.body.result.pending_review_count,
    learning_events: Number(assessmentCounts.learning_events),
    mastery_states: Number(assessmentCounts.mastery_states),
    mastery_events: Number(assessmentCounts.mastery_events),
    agent_create: agentRecommendation.status,
    agent_replay: replayedAgentRecommendation.status,
    agent_conflict: conflictingAgentRecommendation.status,
    gemini_requests: geminiRequestCount,
    agent_audits: Number(assessmentCounts.agent_audits),
    wellness_low: lowWellness.body.check_in.policy.risk_level,
    wellness_replay: replayedLowWellness.status,
    wellness_conflict: conflictingLowWellness.status,
    wellness_high: highWellness.body.check_in.policy.risk_level,
    wellness_medium: mediumWellness.body.check_in.policy.risk_level,
    wellness_urgent: urgentWellness.body.check_in.policy.risk_level,
    wellness_deleted: deletedWellness.body.deleted_count,
    wellness_exported: exportedWellness.body.check_ins.length,
    recovery_plan_minutes: recoveryPlan.body.plan.total_study_minutes,
    reduced_short_plan_minutes: reducedShortPlan.body.plan.total_study_minutes,
    foundation_policy: foundationAssessment.body.selection_policy,
    safety_assessment: withheldAssessment.body.retrieval_status,
    safety_agent: withheldAgent.body.error,
    student_id: createdProfile.body.student.student_id,
  }),
);
