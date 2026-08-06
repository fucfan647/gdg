# Smart Education Agent

Monorepo cho nền tảng học tập thích ứng dành cho học sinh lớp 12, triển khai theo
blueprint Google Cloud trong `Smart_Education_Agent_GCP_Blueprint.docx`.

## Yêu cầu

- Node.js 20.9 trở lên
- pnpm 11.20.0

## Chạy local

```bash
pnpm install
pnpm dev
```

- Web: http://localhost:3000
- API health check: http://localhost:3001/health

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
