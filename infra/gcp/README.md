# GCP staging deployment

Thư mục này triển khai hai Cloud Run service và một migration job:

- `smart-education-api-staging`: Fastify API, public ingress nhưng endpoint nghiệp
  vụ vẫn yêu cầu Firebase ID token.
- `smart-education-web-staging`: Next.js standalone server.
- `smart-education-migrate-staging`: chạy migration một lần trước revision API.

## Tài nguyên phải có trước

- Một Google Cloud project có billing và Firebase Authentication đã bật.
- Một Docker Artifact Registry repository đã tạo trong region triển khai.
- Một Cloud SQL for PostgreSQL instance. Lấy connection name theo dạng
  `PROJECT:REGION:INSTANCE`.
- Secret Manager secret chứa `DATABASE_URL`, ví dụ
  `postgresql://APP_USER:URL_ENCODED_PASSWORD@localhost/APP_DATABASE`.
- Secret Manager secret chứa Gemini API key.
- API service account có `roles/cloudsql.client` và quyền
  `roles/secretmanager.secretAccessor` trên đúng hai secret.
- Web service account không cần quyền truy cập Cloud SQL hay secrets.
- Người deploy có quyền Cloud Run, Cloud Build, Artifact Registry và
  `iam.serviceAccounts.actAs` với hai runtime service account.

Không đặt `FIREBASE_AUTH_EMULATOR_HOST` hoặc
`NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL` trong staging. Firebase web configuration
là client configuration; Gemini key và database credential chỉ được đưa vào API
qua Secret Manager.

## Triển khai

Chạy từ repository root bằng PowerShell 7 hoặc Windows PowerShell:

```powershell
.\infra\gcp\deploy-staging.ps1 `
  -ProjectId "your-project" `
  -Region "your-region" `
  -ArtifactRepository "smart-education" `
  -CloudSqlConnectionName "your-project:your-region:smart-education-staging" `
  -ApiServiceAccount "smart-education-api@your-project.iam.gserviceaccount.com" `
  -WebServiceAccount "smart-education-web@your-project.iam.gserviceaccount.com" `
  -DatabaseSecret "smart-education-database-url-staging" `
  -GeminiSecret "smart-education-gemini-api-key-staging" `
  -DatabaseSecretVersion 1 `
  -GeminiSecretVersion 1 `
  -FirebaseApiKey "firebase-web-api-key" `
  -FirebaseAuthDomain "your-project.firebaseapp.com" `
  -FirebaseAppId "firebase-web-app-id"
```

Script bật các API cần dùng, kiểm tra Docker Artifact Registry repository, build
image bằng Cloud Build, chạy migration job, deploy API, build web với API URL vừa
tạo, deploy web rồi cập nhật CORS của API bằng web URL thật. Mỗi secret version là
tham số bắt buộc; không dùng `latest` để revision có thể tái tạo và rollback.

## Build image local

```bash
docker build --target api-runtime -t smart-education-api:local .
docker build --target web-runtime \
  --build-arg NEXT_PUBLIC_API_URL=http://localhost:3001 \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-smart-education.firebaseapp.com \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-smart-education \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=demo-app-id \
  -t smart-education-web:local .
```

API image mặc định chạy `node dist/server.js`. Cùng image được migration job ghi đè
command thành `node dist/db/migrate.js`. Cả hai runtime image chạy bằng Linux user
`node`, lắng nghe `PORT=8080` và có Docker health check.

## Chưa thuộc nhóm này

- Cloud Armor, HTTPS Load Balancer/custom domain và shared rate limiting.
- CI trigger tự deploy sau commit.
- Cloud Monitoring dashboard, alert và SLO.
- Provision Cloud SQL, secret value hoặc IAM binding tự động. Đây là tài nguyên có
  chi phí/quyền truy cập nên cần project, region và owner quyết định trước.
