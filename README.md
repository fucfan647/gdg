# Smart Education Agent

Monorepo cho nền tảng học tập thích ứng dành cho học sinh lớp 12, triển khai theo
blueprint Google Cloud trong `Smart_Education_Agent_GCP_Blueprint.docx`.

Các lựa chọn triển khai chưa được blueprint quy định được ghi tại
[`docs/decisions`](docs/decisions/README.md). ADR ở trạng thái `Proposed` cần được
chủ dự án duyệt trước khi phát triển tính năng phụ thuộc vào chúng.

## Yêu cầu

- Node.js 20.9 trở lên
- pnpm 11.20.0

## Chạy local

```bash
pnpm install
docker compose up -d postgres
DATABASE_URL=postgresql://smart_education:smart_education@localhost:5432/smart_education pnpm --filter @smart-education/api db:migrate
DATABASE_URL=postgresql://smart_education:smart_education@localhost:5432/smart_education pnpm dev
```

- Web: http://localhost:3000
- API health check: http://localhost:3001/health
- Tạo hồ sơ ẩn danh: `POST http://localhost:3001/v1/students`

Hồ sơ onboarding chỉ lưu dữ liệu học tập ẩn danh, không thu tên hoặc email. API đọc và
cập nhật hồ sơ sẽ được thêm sau khi có lớp xác thực.

## Kiểm tra chất lượng

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Cấu trúc

- `apps/web`: giao diện Next.js App Router.
- `apps/api`: API Fastify dành cho Cloud Run.
- `packages/contracts`: Zod schema và type dùng chung giữa web/API.
