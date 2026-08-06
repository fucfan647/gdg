# Technical decision register

Thư mục này ghi lại các quyết định kỹ thuật của dự án. Một lựa chọn đã xuất hiện
trong code không đồng nghĩa với việc lựa chọn đó đã được duyệt.

## Trạng thái

- `Proposed`: đang chờ chủ dự án duyệt hoặc yêu cầu thay đổi.
- `Accepted`: đã được duyệt và là cơ sở cho các thay đổi tiếp theo.
- `Superseded`: đã được thay thế bởi một ADR mới.

## Danh sách quyết định

| ADR | Nội dung | Trạng thái |
| --- | --- | --- |
| [0001](0001-application-stack.md) | TypeScript monorepo và application stack | Accepted |
| [0002](0002-operational-database.md) | Cơ sở dữ liệu vận hành cho MVP | Accepted |
| [0003](0003-identity-and-data-boundary.md) | Xác thực và ranh giới dữ liệu | Accepted |
| [0004](0004-mvp-learning-scope.md) | Phạm vi học tập của MVP | Accepted |
| [0005](0005-deterministic-daily-planner.md) | Planner hằng ngày deterministic | Accepted |
| [0006](0006-canonical-question-assessment.md) | Canonical question model và Assessment rule-first | Accepted |
| [0007](0007-manual-content-review.md) | Ingestion thủ công và quality gate phát hành nội dung | Accepted |
| [0008](0008-mastery-adaptive-retrieval.md) | Fractional Elo mastery và adaptive retrieval 70/20/10 | Accepted |
| [0009](0009-gemini-advisory-orchestration.md) | Gemini làm lớp cố vấn có kiểm soát | Accepted |
| [0010](0010-wellness-safety-guardrail.md) | Wellness rule-first và safety guardrail | Accepted |
| [0011](0011-observability-and-foundation-evaluation.md) | Observability và foundation golden evaluation | Accepted |
| [0012](0012-cloud-run-staging-packaging.md) | Đóng gói staging trên Cloud Run | Accepted |

Các thay đổi tiếp theo phải tuân theo ADR ở trạng thái `Accepted`. Khi một quyết
định cần thay đổi, tạo ADR thay thế thay vì sửa lại lịch sử quyết định.
