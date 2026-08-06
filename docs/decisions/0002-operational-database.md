# ADR 0002: Cơ sở dữ liệu vận hành cho MVP

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Blueprint cho phép MVP bắt đầu với một cơ sở dữ liệu vận hành và đề cập Cloud SQL,
Firestore cùng PostgreSQL/pgvector. Blueprint không quy định version, driver, ORM,
tên bảng hay migration tool.

## Đề xuất

- Dùng PostgreSQL 18 cho dữ liệu vận hành; local chạy bằng Docker và production
  dùng Cloud SQL for PostgreSQL.
- Dùng SQL migration tường minh và Postgres.js; chưa đưa ORM vào MVP.
- Lưu hồ sơ học tập, mục tiêu và kết quả đánh giá trong PostgreSQL.
- Chưa dùng Firestore cho đến khi có yêu cầu realtime/offline cụ thể.
- Chỉ thêm pgvector khi triển khai RAG; chưa coi schema hiện tại là vector store.

## Lý do

- Dữ liệu học sinh, mục tiêu, câu hỏi và attempt có quan hệ rõ ràng.
- Một database làm giảm chi phí vận hành và độ phức tạp ở giai đoạn MVP.
- SQL migration trực tiếp giúp schema và transaction dễ kiểm tra.

## Hệ quả

- Realtime/offline sync chưa nằm trong phạm vi hiện tại.
- Khi thêm pgvector phải tạo ADR/schema riêng cho embedding, metadata và chính
  sách xóa dữ liệu.
- Nếu nhóm cần tốc độ phát triển CRUD cao hơn khả năng kiểm soát SQL trực tiếp,
  quyết định không dùng ORM phải được xem xét lại.
