import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import postgres from "postgres";

const apiUrl = process.env.SMOKE_API_URL ?? "http://127.0.0.1:3001";
const authEmulatorUrl = process.env.SMOKE_AUTH_EMULATOR_URL ?? "http://127.0.0.1:9099";
const databaseUrl = process.env.DATABASE_URL;
assert.ok(databaseUrl, "DATABASE_URL is required for the isolated foundation smoke test.");

const sql = postgres(databaseUrl, { max: 1 });
const sourceId = `src_${randomUUID()}`;
const contextId = `ctx_${randomUUID()}`;
const questionFixtures = [
  {
    questionRevisionId: `qrv_${randomUUID()}`,
    questionId: `que_${randomUUID()}`,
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
    parentContextId: null,
  },
  {
    questionRevisionId: `qrv_${randomUUID()}`,
    questionId: `que_${randomUUID()}`,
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
    parentContextId: null,
  },
  {
    questionRevisionId: `qrv_${randomUUID()}`,
    questionId: `que_${randomUUID()}`,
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
    parentContextId: null,
  },
  {
    questionRevisionId: `qrv_${randomUUID()}`,
    questionId: `que_${randomUUID()}`,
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
    parentContextId: null,
  },
  {
    questionRevisionId: `qrv_${randomUUID()}`,
    questionId: `que_${randomUUID()}`,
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
    parentContextId: contextId,
  },
];

await sql.begin(async (transaction) => {
  const createdAt = new Date().toISOString();
  await transaction`
    INSERT INTO question_sources (
      id,
      publisher,
      source_url,
      source_year,
      source_citation,
      license_status,
      checksum,
      created_at
    ) VALUES (
      ${sourceId},
      'Smart Education smoke fixture',
      null,
      2026,
      'Nội dung nội bộ chỉ dùng cho isolated smoke test.',
      'INTERNAL_AUTHORED',
      ${`smoke-${randomUUID()}`},
      ${createdAt}
    )
  `;
  await transaction`
    INSERT INTO question_contexts (id, source_id, content, media_refs, created_at)
    VALUES (
      ${contextId},
      ${sourceId},
      'Một đại lượng tăng từ 10 lên 15 trong ba kỳ quan sát liên tiếp.',
      ${transaction.json([])},
      ${createdAt}
    )
  `;

  for (const fixture of questionFixtures) {
    await transaction`
      INSERT INTO question_revisions (
        id,
        question_id,
        revision,
        is_current,
        source_id,
        source_revision,
        parent_context_id,
        content_hash,
        subject_code,
        subject_name,
        curriculum_version,
        grade,
        domain,
        topic,
        cognitive_level,
        question_type,
        difficulty,
        stem,
        options,
        statements,
        answer_format,
        estimated_minutes,
        media_refs,
        formulas_latex,
        explanation_preview,
        validation_status,
        reviewer_id,
        conflict_flag,
        visibility,
        created_at
      ) VALUES (
        ${fixture.questionRevisionId},
        ${fixture.questionId},
        1,
        true,
        ${sourceId},
        1,
        ${fixture.parentContextId},
        ${`content-${randomUUID()}`},
        'MATH',
        'Toán',
        'GDPT_2018',
        12,
        'SMOKE_TEST',
        ${fixture.topic},
        'APPLY',
        ${fixture.type},
        ${fixture.difficulty},
        ${fixture.stem},
        ${transaction.json(fixture.options)},
        ${transaction.json(fixture.statements)},
        ${fixture.answerFormat},
        3,
        ${transaction.json([])},
        ${transaction.json([])},
        'Nêu mục tiêu kỹ năng, không chứa đáp án.',
        'APPROVED',
        'smoke-reviewer',
        false,
        'STUDENT',
        ${createdAt}
      )
    `;
    await transaction`
      INSERT INTO question_skills (question_revision_id, skill_id, weight)
      VALUES (${fixture.questionRevisionId}, ${fixture.skillId}, 1)
    `;
    await transaction`
      INSERT INTO question_solutions (
        question_revision_id,
        answer_private,
        numeric_tolerance,
        rubric,
        explanation_steps,
        common_traps,
        visibility
      ) VALUES (
        ${fixture.questionRevisionId},
        ${transaction.json(fixture.answerPrivate)},
        ${fixture.numericTolerance},
        ${transaction.json(fixture.rubric)},
        ${transaction.json(fixture.explanationSteps)},
        ${transaction.json(fixture.commonTraps)},
        'PRIVATE_AFTER_SUBMIT'
      )
    `;
  }
});

const authResponse = await fetch(
  `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: `foundation-smoke-${randomUUID()}@example.test`,
      password: "FoundationSmoke123!",
      returnSecureToken: true,
    }),
  },
);
const authBody = await authResponse.json();
assert.equal(authResponse.status, 200, JSON.stringify(authBody));

async function request(method, path, body) {
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${authBody.idToken}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  return { status: response.status, body: await response.json() };
}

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

const firstPlan = await request("POST", "/v1/plans/daily", {
  date: "2026-08-07",
  available_minutes: 150,
});
assert.equal(firstPlan.status, 201, JSON.stringify(firstPlan.body));
assert.equal(firstPlan.body.plan.version, 1);
assert.equal(firstPlan.body.plan.total_study_minutes, 150);
assert.equal(firstPlan.body.plan.blocks.length, 3);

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
assert.equal(practiceAssessment.body.assessment.items.length, 5);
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

const replayedSubmission = await request(
  "POST",
  `/v1/assessments/${practiceAssessment.body.assessment.assessment_id}/submissions`,
  { submission_id: submissionId, responses: assessmentResponses },
);
assert.equal(replayedSubmission.status, 200, JSON.stringify(replayedSubmission.body));
assert.equal(replayedSubmission.body.replayed, true);
assert.deepEqual(replayedSubmission.body.result, assessmentSubmission.body.result);

const conflictingSubmission = await request(
  "POST",
  `/v1/assessments/${practiceAssessment.body.assessment.assessment_id}/submissions`,
  { submission_id: randomUUID(), responses: assessmentResponses },
);
assert.equal(conflictingSubmission.status, 409, JSON.stringify(conflictingSubmission.body));

const [assessmentCounts] = await sql`
  SELECT
    (SELECT COUNT(*) FROM attempts WHERE assessment_id = ${practiceAssessment.body.assessment.assessment_id}) AS attempts,
    (SELECT COUNT(*) FROM learning_events WHERE assessment_id = ${practiceAssessment.body.assessment.assessment_id}) AS learning_events,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'assessment.created') AS assessment_created,
    (SELECT COUNT(*) FROM audit_events WHERE actor_user_id = ${authBody.localId} AND event_type = 'assessment.submitted') AS assessment_submitted
`;
assert.equal(Number(assessmentCounts.attempts), 5);
assert.equal(Number(assessmentCounts.learning_events), 5);
assert.equal(Number(assessmentCounts.assessment_created), 1);
assert.equal(Number(assessmentCounts.assessment_submitted), 1);

await sql.end();

console.log(
  JSON.stringify({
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
    assessment_empty: emptyAssessment.body.retrieval_status,
    assessment_create: practiceAssessment.status,
    assessment_submit: assessmentSubmission.status,
    assessment_replay: replayedSubmission.status,
    assessment_conflict: conflictingSubmission.status,
    assessment_auto_score: assessmentSubmission.body.result.auto_score,
    assessment_pending_review: assessmentSubmission.body.result.pending_review_count,
    learning_events: Number(assessmentCounts.learning_events),
    student_id: createdProfile.body.student.student_id,
  }),
);
