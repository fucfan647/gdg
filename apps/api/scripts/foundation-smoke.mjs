import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const apiUrl = process.env.SMOKE_API_URL ?? "http://127.0.0.1:3001";
const authEmulatorUrl = process.env.SMOKE_AUTH_EMULATOR_URL ?? "http://127.0.0.1:9099";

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
    student_id: createdProfile.body.student.student_id,
  }),
);
