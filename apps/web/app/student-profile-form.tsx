"use client";

import {
  AuthenticationErrorResponseSchema,
  RateLimitErrorResponseSchema,
  type StudentProfile,
  StudentProfileConflictErrorResponseSchema,
  StudentProfileNotFoundErrorResponseSchema,
  StudentProfileResponseSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import { getApps, initializeApp } from "firebase/app";
import {
  type Auth,
  connectAuthEmulator,
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { type FormEvent, useEffect, useState } from "react";
import { AgentAdvisor } from "./agent-advisor";
import { ContentReviewerConsole } from "./content-reviewer-console";
import { DailyPlanner } from "./daily-planner";
import { PracticeAssessment } from "./practice-assessment";
import { WellnessCheckIn } from "./wellness-check-in";

const subjects = [
  { code: "MATH", name: "Toán" },
  { code: "PHYSICS", name: "Vật lý" },
  { code: "CHEMISTRY", name: "Hóa học" },
] as const;

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

async function fetchStudentProfile(user: User) {
  const idToken = await user.getIdToken();
  const response = await fetch(`${apiUrl}/v1/students/me`, {
    headers: { authorization: `Bearer ${idToken}` },
  });
  const body: unknown = await response.json();

  if (response.status === 401) {
    throw new Error(AuthenticationErrorResponseSchema.parse(body).message);
  }

  if (response.status === 404) {
    StudentProfileNotFoundErrorResponseSchema.parse(body);
    return null;
  }

  if (!response.ok) {
    throw new Error(`API trả về mã ${response.status}.`);
  }

  return StudentProfileResponseSchema.parse(body).student;
}

export function StudentProfileForm() {
  const [firebaseAuth, setFirebaseAuth] = useState<Auth | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authState, setAuthState] = useState<"loading" | "signed-out" | "signed-in" | "error">(
    "loading",
  );
  const [authAction, setAuthAction] = useState<"idle" | "signing-in" | "signing-out">("idle");
  const [authMessage, setAuthMessage] = useState("");
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileState, setProfileState] = useState<
    "idle" | "loading" | "missing" | "ready" | "error"
  >("idle");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
      const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
      const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;

      if (!apiKey || !authDomain || !projectId || !appId) {
        throw new Error(
          "Thiếu cấu hình Firebase public. Hãy tạo apps/web/.env.local từ .env.example.",
        );
      }

      const appName = "smart-education-web";
      const existingApp = getApps().find((app) => app.name === appName);
      const firebaseApp =
        existingApp ?? initializeApp({ apiKey, authDomain, projectId, appId }, appName);
      const auth = getAuth(firebaseApp);
      const emulatorUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;

      if (!existingApp && emulatorUrl) {
        connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
      }

      setFirebaseAuth(auth);

      return onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser);
        setAuthState(currentUser ? "signed-in" : "signed-out");
      });
    } catch (error) {
      setAuthState("error");
      setAuthMessage(error instanceof Error ? error.message : "Không thể khởi tạo Firebase Auth.");
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setProfileState("idle");
      return;
    }

    let ignoreResult = false;
    setProfileState("loading");
    setMessage("");

    fetchStudentProfile(user)
      .then((student) => {
        if (ignoreResult) {
          return;
        }
        setProfile(student);
        setProfileState(student ? "ready" : "missing");
      })
      .catch((error) => {
        if (ignoreResult) {
          return;
        }
        setProfileState("error");
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Không thể tải hồ sơ học tập.");
      });

    return () => {
      ignoreResult = true;
    };
  }, [user]);

  async function handleSignIn() {
    if (!firebaseAuth) {
      return;
    }

    setAuthAction("signing-in");
    setAuthMessage("");
    try {
      await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Không thể đăng nhập.");
    } finally {
      setAuthAction("idle");
    }
  }

  async function handleSignOut() {
    if (!firebaseAuth) {
      return;
    }

    setAuthAction("signing-out");
    setAuthMessage("");
    try {
      await signOut(firebaseAuth);
      setProfile(null);
      setProfileState("idle");
      setStatus("idle");
      setMessage("");
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Không thể đăng xuất.");
    } finally {
      setAuthAction("idle");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user) {
      setStatus("error");
      setMessage("Hãy đăng nhập trước khi lưu hồ sơ.");
      return;
    }

    setStatus("submitting");
    setMessage("");

    const form = new FormData(event.currentTarget);
    const availabilityWindowCount = Number(form.get("availability_window_count"));
    const editableProfile = {
      timezone: String(form.get("timezone")),
      available_time_windows: Array.from({ length: availabilityWindowCount }, (_, index) => ({
        start: String(form.get(`available_start_${index}`)),
        end: String(form.get(`available_end_${index}`)),
      })),
      target_sleep_window: {
        start: String(form.get("sleep_start")),
        end: String(form.get("sleep_end")),
      },
      admissions_goal: {
        exam_year: Number(form.get("exam_year")),
        subject_goals: subjects.map((subject) => ({
          subject_code: subject.code,
          subject_name: subject.name,
          current_score: Number(form.get(`${subject.code}_current`)),
          target_score: Number(form.get(`${subject.code}_target`)),
        })),
      },
    };
    const isUpdate = profile !== null;

    try {
      const idToken = await user.getIdToken();
      const response = await fetch(
        isUpdate ? `${apiUrl}/v1/students/me` : `${apiUrl}/v1/students`,
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: {
            authorization: `Bearer ${idToken}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(isUpdate ? editableProfile : { grade: 12, ...editableProfile }),
        },
      );
      const body: unknown = await response.json();

      if (response.status === 401) {
        setStatus("error");
        setMessage(AuthenticationErrorResponseSchema.parse(body).message);
        return;
      }

      if (response.status === 429) {
        setStatus("error");
        setMessage(RateLimitErrorResponseSchema.parse(body).message);
        return;
      }

      if (response.status === 400) {
        const error = ValidationErrorResponseSchema.parse(body);
        setStatus("error");
        setMessage(error.issues.map((issue) => issue.message).join(" "));
        return;
      }

      if (response.status === 404) {
        setProfile(null);
        setProfileState("missing");
        setStatus("error");
        setMessage(StudentProfileNotFoundErrorResponseSchema.parse(body).message);
        return;
      }

      if (response.status === 409) {
        const conflict = StudentProfileConflictErrorResponseSchema.parse(body);
        const existingProfile = await fetchStudentProfile(user);
        setProfile(existingProfile);
        setProfileState(existingProfile ? "ready" : "missing");
        setStatus("error");
        setMessage(conflict.message);
        return;
      }

      if (!response.ok) {
        throw new Error(`API trả về mã ${response.status}.`);
      }

      const result = StudentProfileResponseSchema.parse(body);
      setProfile(result.student);
      setProfileState("ready");
      setStatus("success");
      setMessage(
        isUpdate ? "Đã cập nhật hồ sơ học tập." : `Đã tạo hồ sơ ${result.student.student_id}.`,
      );
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Không thể lưu hồ sơ.");
    }
  }

  const showProfileFields =
    authState === "signed-in" && (profileState === "missing" || profileState === "ready");
  const availabilityWindows = profile?.available_time_windows ?? [{ start: "19:00", end: "22:00" }];

  return (
    <section className="onboarding">
      <div className="form-heading">
        <div>
          <p className="step-label">HỒ SƠ HỌC TẬP</p>
          <h2>{profile ? "Cập nhật mục tiêu" : "Tạo hồ sơ học tập"}</h2>
        </div>
        <span className="privacy-note">Không lưu tên hoặc email</span>
      </div>

      <div className={`auth-panel auth-panel--${authState}`}>
        <div>
          <strong>
            {authState === "loading"
              ? "Đang kiểm tra đăng nhập"
              : authState === "signed-in"
                ? "Đã xác thực bằng Firebase"
                : authState === "error"
                  ? "Firebase Auth chưa sẵn sàng"
                  : "Cần đăng nhập để tiếp tục"}
          </strong>
          <p>Firebase quản lý danh tính; cơ sở dữ liệu học tập chỉ lưu mã người dùng xác thực.</p>
        </div>
        {authState === "signed-out" ? (
          <button type="button" onClick={handleSignIn} disabled={authAction === "signing-in"}>
            {authAction === "signing-in" ? "Đang đăng nhập..." : "Đăng nhập bằng Google"}
          </button>
        ) : null}
        {authState === "signed-in" ? (
          <button
            className="button-secondary"
            type="button"
            onClick={handleSignOut}
            disabled={authAction === "signing-out"}
          >
            {authAction === "signing-out" ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        ) : null}
      </div>
      {authMessage ? (
        <p className="form-message form-message--error" role="alert">
          {authMessage}
        </p>
      ) : null}

      {profileState === "loading" ? (
        <p className="profile-loading" role="status">
          Đang tải hồ sơ học tập...
        </p>
      ) : null}

      {showProfileFields ? (
        <form
          className="profile-fields"
          key={profile?.updated_at ?? "new-profile"}
          onSubmit={handleSubmit}
        >
          <div className="field-grid">
            <label>
              Năm thi
              <input
                name="exam_year"
                type="number"
                min="2026"
                max="2100"
                defaultValue={profile?.admissions_goal.exam_year}
                required
              />
            </label>
            <label>
              Múi giờ
              <input
                name="timezone"
                defaultValue={profile?.timezone ?? "Asia/Ho_Chi_Minh"}
                required
              />
            </label>
            <input
              name="availability_window_count"
              type="hidden"
              defaultValue={availabilityWindows.length}
            />
            {availabilityWindows.map((window, index) => (
              <div className="availability-window" key={`${window.start}-${window.end}`}>
                <label>
                  Có thể học từ {availabilityWindows.length > 1 ? `(${index + 1})` : ""}
                  <input
                    name={`available_start_${index}`}
                    type="time"
                    defaultValue={window.start}
                    required
                  />
                </label>
                <label>
                  Đến
                  <input
                    name={`available_end_${index}`}
                    type="time"
                    defaultValue={window.end}
                    required
                  />
                </label>
              </div>
            ))}
            <label>
              Bắt đầu ngủ
              <input
                name="sleep_start"
                type="time"
                defaultValue={profile?.target_sleep_window.start ?? "23:00"}
                required
              />
            </label>
            <label>
              Thức dậy
              <input
                name="sleep_end"
                type="time"
                defaultValue={profile?.target_sleep_window.end ?? "06:30"}
                required
              />
            </label>
          </div>

          <fieldset>
            <legend>Điểm hiện tại và mục tiêu</legend>
            <div className="score-grid">
              {subjects.map((subject) => {
                const goal = profile?.admissions_goal.subject_goals.find(
                  (subjectGoal) => subjectGoal.subject_code === subject.code,
                );

                return (
                  <div className="score-card" key={subject.code}>
                    <strong>{subject.name}</strong>
                    <label>
                      Hiện tại
                      <input
                        name={`${subject.code}_current`}
                        type="number"
                        min="0"
                        max="10"
                        step="0.1"
                        defaultValue={goal?.current_score}
                        required
                      />
                    </label>
                    <label>
                      Mục tiêu
                      <input
                        name={`${subject.code}_target`}
                        type="number"
                        min="0"
                        max="10"
                        step="0.1"
                        defaultValue={goal?.target_score}
                        required
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <div className="form-actions">
            <button type="submit" disabled={status === "submitting"}>
              {status === "submitting"
                ? "Đang lưu..."
                : profile
                  ? "Cập nhật hồ sơ"
                  : "Tạo hồ sơ học tập"}
            </button>
            {message ? (
              <p className={`form-message form-message--${status}`} role="status">
                {message}
              </p>
            ) : null}
          </div>
        </form>
      ) : null}

      {profile && user ? (
        <>
          <WellnessCheckIn key={`wellness-${profile.updated_at}`} user={user} profile={profile} />
          <DailyPlanner key={profile.updated_at} user={user} profile={profile} />
          <AgentAdvisor key={`agent-${profile.updated_at}`} user={user} profile={profile} />
          <PracticeAssessment user={user} />
        </>
      ) : null}

      {user ? <ContentReviewerConsole user={user} /> : null}

      {profileState === "error" && message ? (
        <p className="form-message form-message--error" role="alert">
          {message}
        </p>
      ) : null}
    </section>
  );
}
