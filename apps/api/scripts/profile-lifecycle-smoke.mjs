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
      email: `profile-smoke-${randomUUID()}@example.test`,
      password: "ProfileSmoke123!",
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

const created = await request("POST", "/v1/students", profile);
assert.equal(created.status, 201, JSON.stringify(created.body));

const fetched = await request("GET", "/v1/students/me");
assert.equal(fetched.status, 200, JSON.stringify(fetched.body));
assert.equal(fetched.body.student.student_id, created.body.student.student_id);

const duplicate = await request("POST", "/v1/students", profile);
assert.equal(duplicate.status, 409, JSON.stringify(duplicate.body));
assert.equal(duplicate.body.error, "PROFILE_ALREADY_EXISTS");

const updated = await request("PATCH", "/v1/students/me", {
  timezone: "Asia/Bangkok",
  target_sleep_window: { start: "22:45", end: "06:30" },
});
assert.equal(updated.status, 200, JSON.stringify(updated.body));
assert.equal(updated.body.student.timezone, "Asia/Bangkok");

const fetchedAgain = await request("GET", "/v1/students/me");
assert.equal(fetchedAgain.status, 200, JSON.stringify(fetchedAgain.body));
assert.equal(fetchedAgain.body.student.timezone, "Asia/Bangkok");

const emptyUpdate = await request("PATCH", "/v1/students/me", {});
assert.equal(emptyUpdate.status, 400, JSON.stringify(emptyUpdate.body));

console.log(
  JSON.stringify({
    create: created.status,
    get: fetched.status,
    duplicate: duplicate.status,
    patch: updated.status,
    get_after_patch: fetchedAgain.status,
    empty_patch: emptyUpdate.status,
    student_id: created.body.student.student_id,
  }),
);
