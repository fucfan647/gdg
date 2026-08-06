# ADR 0012: Đóng gói staging trên Cloud Run

- Trạng thái: Accepted
- Ngày: 2026-08-06

## Bối cảnh

Logic MVP đã có API Fastify, web Next.js, PostgreSQL, Firebase Authentication và
Gemini nhưng mới chạy local. Blueprint yêu cầu Cloud Run modular monolith, Cloud
SQL, Secret Manager/IAM và `min instances=0` ở môi trường phát triển. Cần một đường
deploy tái tạo được trước khi thêm CI/CD và edge security.

## Quyết định

- Dùng một Dockerfile đa target tạo image `api-runtime` và `web-runtime`. Cả hai
  dùng Node.js 22, chạy bằng Linux user `node`, nghe biến `PORT` và không chứa file
  `.env` hay dependency phát triển trong runtime output.
- API được đóng gói bằng `pnpm deploy --prod`; web dùng Next.js standalone output.
  Firebase web configuration được bake vào client khi build. Database credential và
  Gemini API key tuyệt đối không đi qua build args.
- Local dùng `DATABASE_URL` qua TCP. Cloud Run thêm `DATABASE_SOCKET_PATH` trỏ tới
  `/cloudsql/PROJECT:REGION:INSTANCE/.s.PGSQL.5432`; Postgres.js dùng Unix socket do
  Cloud Run mount khi service gắn Cloud SQL instance.
- Migration dùng cùng API image nhưng chạy bằng Cloud Run Job một task, không retry
  và phải hoàn tất trước khi deploy service. API instance không tự migrate khi khởi
  động để tránh nhiều instance tranh chấp migration.
- Staging API và web dùng `min instances=0`, `max instances=3`. API concurrency là
  40 để giới hạn connection/quota pressure; web concurrency là 80. `/ready` là
  startup probe của API và `/health` là liveness probe.
- Secret Manager được inject thành environment variable với version số bắt buộc.
  Runtime service account phải được cấp quyền đúng secret và Cloud SQL; script không
  tự cấp IAM rộng hoặc tạo Cloud SQL/secret value.
- Cloud Run services public để trình duyệt truy cập. API vẫn xác thực Firebase ID
  token và quyền reviewer ở application layer. Load Balancer, Cloud Armor và shared
  rate limiting thuộc nhóm security/CI tiếp theo.

## Hệ quả

- Có thể build cùng artifact ở local và Cloud Build, chạy migration có kiểm soát và
  tạo URL staging cho teammate sau khi owner cung cấp tài nguyên GCP.
- Web phải build lại khi API URL hoặc Firebase web configuration thay đổi vì biến
  `NEXT_PUBLIC_*` nằm trong client bundle.
- Giới hạn ba API instance bảo vệ Cloud SQL ở staging nhưng chưa thay thế connection
  budget, load test và rate limit tại edge trước pilot.
