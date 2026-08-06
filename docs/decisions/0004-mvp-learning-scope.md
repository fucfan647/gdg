# ADR 0004: Phạm vi học tập của MVP

- Status: Proposed
- Date: 2026-08-06

## Bối cảnh

Blueprint hướng tới học sinh lớp 12 nhưng không chốt tổ hợp môn, chương trình cụ
thể, nguồn nội dung hay các giá trị điểm mặc định. Giao diện hiện dùng ba môn Toán,
Vật lý và Hóa học như một giả định ban đầu.

## Đề xuất

- MVP đầu tiên phục vụ học sinh lớp 12 theo tổ hợp A00: Toán, Vật lý và Hóa học.
- Người dùng nhập điểm hiện tại, điểm mục tiêu, ngày thi và thời lượng học; không
  dùng điểm mẫu làm dữ liệu mặc định trong production.
- Chỉ triển khai planner/assessment cho các chủ đề có nguồn nội dung và tiêu chí
  đánh giá đã được kiểm duyệt.
- Việc thêm môn hoặc tổ hợp khác phải đi kèm taxonomy, nguồn nội dung và bộ test
  chất lượng tương ứng.

## Lý do

- Phạm vi hẹp giúp kiểm chứng đầy đủ luồng onboarding, planning, assessment và RAG
  trước khi nhân rộng.
- Ba môn tạo đủ khác biệt để kiểm tra schema dùng chung mà chưa làm content scope
  vượt quá khả năng kiểm duyệt của MVP.

## Hệ quả

- Sản phẩm chưa phục vụ các tổ hợp hoặc chương trình ngoài phạm vi A00.
- Chủ dự án cần xác nhận A00 có đúng đối tượng pilot hay không trước khi xây taxonomy
  và ingest nội dung.
