# Technical decision register

Thư mục này ghi lại các quyết định kỹ thuật của dự án. Một lựa chọn đã xuất hiện
trong code không đồng nghĩa với việc lựa chọn đó đã được duyệt.

## Trạng thái

- `Proposed`: đang chờ chủ dự án duyệt hoặc yêu cầu thay đổi.
- `Accepted`: đã được duyệt và là cơ sở cho các thay đổi tiếp theo.
- `Superseded`: đã được thay thế bởi một ADR mới.

## Các quyết định đang chờ duyệt

| ADR | Nội dung | Trạng thái |
| --- | --- | --- |
| [0001](0001-application-stack.md) | TypeScript monorepo và application stack | Proposed |
| [0002](0002-operational-database.md) | Cơ sở dữ liệu vận hành cho MVP | Proposed |
| [0003](0003-identity-and-data-boundary.md) | Xác thực và ranh giới dữ liệu | Proposed |
| [0004](0004-mvp-learning-scope.md) | Phạm vi học tập của MVP | Proposed |

Sau khi các ADR được duyệt, đổi trạng thái của từng file sang `Accepted` trong
một commit riêng trước khi tiếp tục triển khai tính năng phụ thuộc vào quyết định
đó.
