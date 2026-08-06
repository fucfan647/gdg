# ADR 0007: Ingestion thủ công và quality gate phát hành nội dung

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Blueprint mô tả pipeline đầy đủ từ source registry, file landing, OCR/extraction,
quality gate, human review đến canonical publish và indexing. MVP cần có nội dung
đã duyệt để Assessment hoạt động, trong khi Document AI, Gemini, Cloud Storage và
vector index thuộc pilot hoặc các nhóm triển khai sau. Vì vậy MVP cần một đường
nhập canonical có provenance và duyệt thủ công, không giả lập OCR hoặc tự động
phát hành nội dung chưa kiểm chứng.

## Quyết định

- Reviewer đăng ký nguồn trước khi tạo câu hỏi. Source registry bắt buộc citation,
  trạng thái license và SHA-256; nguồn bên ngoài bắt buộc có URL. Checksum là duy
  nhất và source cùng audit event được ghi trong một transaction.
- MVP nhận canonical question JSON đã có cấu trúc thay vì nhận PDF/ảnh. Contract
  kiểm tra các gate cấu trúc: năm dạng câu hỏi, đáp án khớp dạng, option/mệnh đề,
  parent context, skill weight, lớp, độ khó và các giới hạn trường dữ liệu.
- Backend tự tính content hash từ phần đề, không nhận hash của client. Cùng một
  content hash không được thuộc hai `question_id` khác nhau. Revision của cùng một
  câu được phép giữ nguyên đề để sửa lời giải; mỗi câu chỉ được có một revision
  `DRAFT` hoặc `IN_REVIEW` tại một thời điểm.
- `conflict_flag=true` chặn submit và publish. Draft hợp lệ chuyển lần lượt qua
  `DRAFT → IN_REVIEW → APPROVED` hoặc `REJECTED`; mọi quyết định review phải có
  ghi chú. Chỉ revision `APPROVED` mới được đánh dấu current, đổi visibility sang
  `STUDENT` và phát event `content.approved`.
- Quyền reviewer dùng Firebase custom claim boolean `content_reviewer`. Backend
  kiểm claim ở mọi content endpoint và trả `403` nếu thiếu; giao diện ẩn console
  chỉ là hành vi trình bày, không phải lớp bảo mật.
- MVP chưa bắt buộc nguyên tắc bốn mắt: cùng một reviewer có thể tạo và duyệt,
  nhưng `created_by`, `reviewer_id`, review note và audit event được lưu để truy
  vết. Tách author/reviewer là một policy cần ADR khác nếu được yêu cầu.
- Chưa triển khai upload file, MIME validation, OCR confidence, Document AI,
  Gemini extraction, near-duplicate semantic check, embedding/vector index hoặc
  takedown workflow. Đây không phải fallback ẩn; các gate tương ứng chỉ được tuyên
  bố hoàn tất khi nhóm pipeline pilot được xây dựng thật.

## Hệ quả

- Assessment có đường tạo dữ liệu `APPROVED` chính thức, không còn phụ thuộc vào
  insert SQL tạm trong smoke test.
- Source, draft, review và publish đều có actor và audit trail; private solution
  chỉ xuất hiện trong API reviewer hoặc response sau khi học sinh nộp bài.
- Exact duplicate được chặn deterministic, nhưng near-duplicate và chất lượng OCR
  vẫn cần pipeline tự động cùng human review ở giai đoạn sau.
