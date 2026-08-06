import { z } from "zod";

const TimeOfDaySchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Thời gian phải có định dạng HH:mm.");

function timeToMinutes(value: string) {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

export const AvailabilityWindowSchema = z
  .object({
    start: TimeOfDaySchema,
    end: TimeOfDaySchema,
  })
  .superRefine((window, context) => {
    if (timeToMinutes(window.start) >= timeToMinutes(window.end)) {
      context.addIssue({
        code: "custom",
        path: ["end"],
        message: "Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.",
      });
    }
  });

export const SleepWindowSchema = z.object({
  start: TimeOfDaySchema,
  end: TimeOfDaySchema,
});

export const SubjectGoalSchema = z
  .object({
    subject_code: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{1,31}$/, "Mã môn học không hợp lệ."),
    subject_name: z.string().trim().min(1).max(64),
    current_score: z.number().min(0).max(10),
    target_score: z.number().min(0).max(10),
  })
  .superRefine((goal, context) => {
    if (goal.target_score < goal.current_score) {
      context.addIssue({
        code: "custom",
        path: ["target_score"],
        message: "Điểm mục tiêu không được thấp hơn điểm hiện tại.",
      });
    }
  });

export const CreateStudentRequestSchema = z
  .object({
    grade: z.literal(12),
    timezone: z.string().refine(
      (timezone) => {
        try {
          new Intl.DateTimeFormat("vi-VN", { timeZone: timezone }).format();
          return true;
        } catch {
          return false;
        }
      },
      { message: "Múi giờ IANA không hợp lệ." },
    ),
    available_time_windows: z.array(AvailabilityWindowSchema).min(1).max(4),
    target_sleep_window: SleepWindowSchema,
    admissions_goal: z.object({
      exam_year: z.number().int().min(2025).max(2100),
      subject_goals: z.array(SubjectGoalSchema).min(1).max(6),
    }),
  })
  .superRefine((profile, context) => {
    const subjectCodes = new Set<string>();
    for (const [index, goal] of profile.admissions_goal.subject_goals.entries()) {
      if (subjectCodes.has(goal.subject_code)) {
        context.addIssue({
          code: "custom",
          path: ["admissions_goal", "subject_goals", index, "subject_code"],
          message: "Mỗi môn học chỉ được xuất hiện một lần.",
        });
      }
      subjectCodes.add(goal.subject_code);
    }

    const sortedWindows = profile.available_time_windows
      .map((window, index) => ({ ...window, index }))
      .sort((left, right) => timeToMinutes(left.start) - timeToMinutes(right.start));

    for (let index = 1; index < sortedWindows.length; index += 1) {
      const previous = sortedWindows[index - 1];
      const current = sortedWindows[index];
      if (previous && current && timeToMinutes(current.start) < timeToMinutes(previous.end)) {
        context.addIssue({
          code: "custom",
          path: ["available_time_windows", current.index],
          message: "Các khung giờ rảnh không được chồng nhau.",
        });
      }
    }
  });

export const StudentProfileSchema = CreateStudentRequestSchema.safeExtend({
  student_id: z.string().regex(/^stu_[0-9a-f-]{36}$/),
  admissions_goal: CreateStudentRequestSchema.shape.admissions_goal.extend({
    target_total_score: z.number().min(0).max(60),
  }),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});

export const CreateStudentResponseSchema = z.object({
  student: StudentProfileSchema,
});

export const ValidationErrorResponseSchema = z.object({
  error: z.literal("INVALID_REQUEST"),
  issues: z.array(
    z.object({
      path: z.string(),
      message: z.string(),
    }),
  ),
});

export const AuthenticationErrorResponseSchema = z.object({
  error: z.literal("UNAUTHENTICATED"),
  message: z.string(),
});

export const RateLimitErrorResponseSchema = z.object({
  statusCode: z.literal(429),
  error: z.literal("RATE_LIMITED"),
  message: z.string(),
});

export type CreateStudentRequest = z.infer<typeof CreateStudentRequestSchema>;
export type StudentProfile = z.infer<typeof StudentProfileSchema>;
