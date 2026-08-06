# Smart Education Agent

Monorepo cho nền tảng học tập thích ứng dành cho học sinh lớp 12, triển khai theo
blueprint Google Cloud trong `Smart_Education_Agent_GCP_Blueprint.docx`.

Các lựa chọn triển khai chưa được blueprint quy định được ghi tại
[`docs/decisions`](docs/decisions/README.md). Các ADR hiện tại đã được chủ dự án
duyệt và là cơ sở cho các bước triển khai tiếp theo.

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
Google trong Firebase Authentication > Sign-in method.

- Web: http://localhost:3000
- API health check: http://localhost:3001/health
- Tạo hồ sơ: `POST http://localhost:3001/v1/students` với header
  `Authorization: Bearer <Firebase ID token>`
- Lấy hồ sơ của tài khoản hiện tại: `GET http://localhost:3001/v1/students/me`
- Cập nhật một phần hồ sơ: `PATCH http://localhost:3001/v1/students/me`

Hồ sơ onboarding chỉ lưu dữ liệu học tập và Firebase UID, không lưu tên hoặc
email. Firebase Authentication quản lý danh tính; API xác minh ID token trước khi
đọc hoặc ghi dữ liệu. Mỗi Firebase UID chỉ được sở hữu một hồ sơ học tập.

Endpoint tạo và cập nhật hồ sơ giới hạn 5 yêu cầu/phút cho mỗi IP trên từng API
instance. Thay đổi thành công sinh `student.created` hoặc `student.updated` audit
event trong cùng transaction PostgreSQL. Bộ giới hạn hiện dùng bộ nhớ của process;
trước khi chạy nhiều Cloud Run instance cần chuyển sang shared store hoặc rate
limiting ở edge.

## Kiểm tra chất lượng

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Khi PostgreSQL, Firebase Auth Emulator và API đang chạy, kiểm tra xuyên suốt vòng
đời hồ sơ bằng:

```bash
pnpm --filter @smart-education/api smoke:profile
```

## Cấu trúc

- `apps/web`: giao diện Next.js App Router.
- `apps/api`: API Fastify dành cho Cloud Run.
- `packages/contracts`: Zod schema và type dùng chung giữa web/API.
