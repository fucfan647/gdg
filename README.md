# Smart Education Agent

Monorepo cho nền tảng học tập thích ứng dành cho học sinh lớp 12, triển khai theo
blueprint Google Cloud trong `Smart_Education_Agent_GCP_Blueprint.docx`.

Các lựa chọn triển khai chưa được blueprint quy định được ghi tại
[`docs/decisions`](docs/decisions/README.md). Các ADR hiện tại đã được chủ dự án
duyệt và là cơ sở cho các bước triển khai tiếp theo.

Đường triển khai staging bằng Cloud Build, Cloud Run, Cloud SQL và Secret Manager
được hướng dẫn tại [`infra/gcp`](infra/gcp/README.md). Script yêu cầu project,
region, service account, Cloud SQL connection name và secret version rõ ràng; nó
không tự tạo tài nguyên có chi phí hoặc tự cấp IAM rộng.

## Yêu cầu

- Node.js 20.9 trở lên
- pnpm 11.20.0

## Chạy local

Sao chép `apps/api/.env.example` thành `apps/api/.env` và
`apps/web/.env.example` thành `apps/web/.env.local`. Các giá trị mẫu kết nối tới
Firebase Authentication Emulator; không dùng `FIREBASE_AUTH_EMULATOR_HOST` trong
production.

```bash
pnpm install
docker compose up -d postgres
pnpm --filter @smart-education/api db:migrate
```

Chạy Auth Emulator ở terminal thứ nhất:

```bash
pnpm auth:emulator
```

Chạy ứng dụng ở terminal thứ hai:

```bash
pnpm dev
```

Khi dùng Firebase thật, thay các giá trị `NEXT_PUBLIC_FIREBASE_*`, đặt
`FIREBASE_PROJECT_ID`, cấu hình Application Default Credentials cho API và bật
Google trong Firebase Authentication > Sign-in method. Đặt `GEMINI_API_KEY` ở
backend và có thể đổi stable model bằng `GEMINI_MODEL`; không tạo biến
`NEXT_PUBLIC_*` cho Gemini key.

- Web: http://localhost:3000
- API health check: http://localhost:3001/health
- API readiness check: http://localhost:3001/ready
- Tạo hồ sơ: `POST http://localhost:3001/v1/students` với header
  `Authorization: Bearer <Firebase ID token>`
- Lấy hồ sơ của tài khoản hiện tại: `GET http://localhost:3001/v1/students/me`
- Cập nhật một phần hồ sơ: `PATCH http://localhost:3001/v1/students/me`
- Tạo wellness check-in: `POST http://localhost:3001/v1/wellness/check-ins`
- Lấy check-in theo ngày: `GET http://localhost:3001/v1/wellness/check-ins?date=YYYY-MM-DD`
- Xuất các check-in còn hiệu lực: `GET http://localhost:3001/v1/wellness/check-ins/export`
- Rút đồng ý và xóa check-in: `DELETE http://localhost:3001/v1/wellness/check-ins`
- Tạo phiên bản kế hoạch ngày: `POST http://localhost:3001/v1/plans/daily`
- Lấy kế hoạch hiện hành: `GET http://localhost:3001/v1/plans/daily?date=YYYY-MM-DD`
- Tạo bài đánh giá từ câu hỏi đã duyệt: `POST http://localhost:3001/v1/assessments/practice`
- Nộp bài và mở lời giải:
  `POST http://localhost:3001/v1/assessments/:assessment_id/submissions`
- Đăng ký nguồn nội dung: `POST http://localhost:3001/v1/content/sources`
- Tạo câu hỏi/revision: `POST http://localhost:3001/v1/content/questions` hoặc
  `POST http://localhost:3001/v1/content/questions/:question_id/revisions`
- Gửi revision để duyệt:
  `POST http://localhost:3001/v1/content/question-revisions/:question_revision_id/submit-review`
- Lấy hàng chờ duyệt: `GET http://localhost:3001/v1/content/review-queue`
- Phê duyệt hoặc từ chối:
  `POST http://localhost:3001/v1/content/question-revisions/:question_revision_id/review`
- Xem mastery của tài khoản hiện tại: `GET http://localhost:3001/v1/mastery`
- Lọc mastery theo môn: `GET http://localhost:3001/v1/mastery?subject_code=MATH`
- Tạo khuyến nghị có kiểm soát từ kế hoạch hiện hành:
  `POST http://localhost:3001/v1/agent/recommendations`

Hồ sơ onboarding chỉ lưu dữ liệu học tập và Firebase UID, không lưu tên hoặc
email. Firebase Authentication quản lý danh tính; API xác minh ID token trước khi
đọc hoặc ghi dữ liệu. Mỗi Firebase UID chỉ được sở hữu một hồ sơ học tập.

Endpoint tạo và cập nhật hồ sơ giới hạn 5 yêu cầu/phút cho mỗi IP trên từng API
instance. Thay đổi thành công sinh `student.created` hoặc `student.updated` audit
event trong cùng transaction PostgreSQL. Bộ giới hạn hiện dùng bộ nhớ của process;
trước khi chạy nhiều Cloud Run instance cần chuyển sang shared store hoặc rate
limiting ở edge.

Planner v2 dùng thuật toán deterministic theo khoảng cách điểm hiện tại–mục tiêu,
khung giờ rảnh, khung giờ ngủ và wellness policy cùng ngày. MEDIUM giữ 80% tải,
HIGH giữ tối đa 50% và chỉ ôn nhẹ, URGENT trả kế hoạch rỗng. Kế hoạch có version;
tạo lại cùng ngày giữ lịch sử và lưu check-in/policy version dùng làm nguồn.

Assessment v1 dùng canonical question model có revision và hỗ trợ đủ năm dạng câu
trong blueprint. API chỉ phát revision `APPROVED`, giữ private solution ở bảng
riêng và chỉ mở solution/rubric sau khi nộp. MCQ, Đúng/Sai và trả lời ngắn được
chấm rule-first; tự luận và đọc hiểu chờ reviewer. Selection lọc theo môn/dạng/độ
khó rồi áp dụng mastery policy 70/20/10. Kho
production không có câu seed; khi chưa ingest nội dung đã duyệt, API trả
`NO_VERIFIED_QUESTION` thay vì tạo câu hoặc nguồn giả.

Content workflow v1 triển khai đường MVP `source registry → canonical draft →
structural gate → human review → publish`. Mọi endpoint content yêu cầu Firebase
custom claim `content_reviewer=true`; API kiểm quyền và ghi actor/audit ở backend.
Reviewer nhập canonical JSON qua console sau khi đăng nhập. Chỉ revision
`APPROVED`, không có conflict mới thành current và sinh `content.approved`.
Upload PDF/ảnh, MIME/OCR, Document AI, Gemini extraction, semantic duplicate và
embedding/index chưa nằm trong nhóm này; phạm vi và quyết định chi tiết ở ADR 0007.

Mastery v1 cập nhật deterministic theo `elo-fractional-v1` từ các attempt đã chấm
tự động. Replay cùng `submission_id` không tạo thêm evidence. Assessment dùng
policy `mastery-70-20-10-v1`: target skill yếu, review skill đã vững, explore skill
chưa biết và công khai `BACKFILL` khi kho không đủ quota. Đây là adaptive metadata
retrieval trên câu `APPROVED`; semantic/vector RAG và IRT chưa được triển khai.

Gemini advisor dùng `@google/genai` ở backend để giải thích trọng tâm và đưa gợi ý
cho các block của kế hoạch hiện hành. Gemini không được đổi lịch hoặc tạo nội dung
học; JSON output phải qua Zod và semantic gate đối chiếu subject, skill, block.
Snapshot gửi model không có danh tính hay dữ liệu giấc ngủ. `request_id` bảo đảm
replay cùng context không gọi model lần nữa; model/prompt/plan version, token usage
và audit event được lưu để truy vết. Chi tiết ở ADR 0009.

Wellness guardrail dùng `wellness-rules-v1` trước planner, assessment và Gemini.
Input chỉ là tín hiệu có cấu trúc với consent rõ ràng, không có nhật ký tự do và
tự hết hạn sau 14 ngày. HIGH đổi assessment thành foundation/review 80/20 và
URGENT dừng lịch học, bài luyện lẫn lời khuyên AI. Không có số hotline hard-code
khi chưa có nguồn đã xác minh. Chi tiết và các ngưỡng MVP ở ADR 0010.

API tách liveness `/health` khỏi readiness `/ready`; readiness chỉ nhận traffic khi
PostgreSQL hoạt động. Mỗi response có `x-request-id`. Structured log chỉ chứa route
template và metadata vận hành, không chứa authorization, Firebase UID, request body
hay tín hiệu wellness thô. Assessment, Gemini và safety escalation có event riêng
để tạo log-based metrics ở bước triển khai GCP. Quyết định chi tiết ở ADR 0011.

## Kiểm tra chất lượng

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm evaluate:foundation
```

`foundation-golden-v1` chạy offline 23 case deterministic cho ranh giới wellness,
constraint planner, chống lộ đáp án assessment và semantic gate của Gemini. Đây là
quality gate nền tảng; gold set RAG 300–500 câu và benchmark retrieval thuộc giai
đoạn pilot sau khi có corpus/vector retrieval.

Trong môi trường Docker cô lập có PostgreSQL, Firebase Auth Emulator, Gemini stub
và API, kiểm tra xuyên suốt vòng đời hồ sơ, planner, assessment và advisor bằng:

```bash
pnpm --filter @smart-education/api smoke:foundation
```

Smoke script dùng API content để đăng ký nguồn, tạo, gửi duyệt và phát hành các
câu hỏi `INTERNAL_AUTHORED` trước khi kiểm tra đủ năm dạng assessment. Không chạy
script này với database production.

## Cấu trúc

- `apps/web`: giao diện Next.js App Router.
- `apps/api`: API Fastify dành cho Cloud Run.
- `packages/contracts`: Zod schema và type dùng chung giữa web/API.
