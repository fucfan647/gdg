# ADR 0001: TypeScript monorepo và application stack

- Status: Proposed
- Date: 2026-08-06

## Bối cảnh

Blueprint mô tả kiến trúc module, structured output và cách triển khai trên Google
Cloud nhưng không bắt buộc ngôn ngữ, framework hay cách tổ chức repository.

## Đề xuất

- Dùng TypeScript cho web, API và contract dùng chung.
- Tổ chức pnpm monorepo gồm `apps/web`, `apps/api` và `packages/contracts`.
- Dùng Next.js cho web, Fastify cho API và Zod cho validation/contract.
- Dùng Biome cho lint/format và Vitest cho test.
- Bắt đầu bằng modular monolith; chỉ tách service khi có nhu cầu vận hành đo được.

## Lý do

- Một ngôn ngữ và một contract giúp giảm sai lệch dữ liệu giữa web và API.
- Fastify phù hợp với API stateless chạy trên Cloud Run.
- Modular monolith giữ MVP đơn giản nhưng vẫn thể hiện ranh giới module trong
  blueprint.

## Hệ quả

- Nhóm phát triển cần thống nhất quy ước TypeScript và pnpm.
- Next.js và Fastify phải được deploy thành hai workload hoặc hai Cloud Run
  service độc lập.
- Việc đổi sang Python hoặc framework khác về sau sẽ cần thay contract/build
  pipeline, vì vậy cần duyệt quyết định này trước khi mở rộng codebase.
