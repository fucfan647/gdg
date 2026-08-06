# ADR 0006: Canonical question model và Assessment rule-first

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Blueprint yêu cầu kho câu hỏi hỗ trợ ngay từ đầu `MCQ_SINGLE`,
`TRUE_FALSE_CLUSTER`, `SHORT_ANSWER`, `ESSAY` và `READING_COMPREHENSION`. Chỉ câu
đã được duyệt mới được phát cho học sinh; đáp án và lời giải phải tách khỏi dữ
liệu trước khi nộp. MVP hiện chưa có ingestion pipeline, reviewer UI, mastery hay
adaptive RAG.

## Quyết định

- PostgreSQL là source-of-truth cho source, context dùng chung, question revision,
  skill link, private solution, assessment item, attempt và learning event.
- Mỗi câu có `question_id` ổn định và revision bất biến. Chỉ revision hiện hành có
  `validation_status=APPROVED`, `visibility=STUDENT`, không có conflict và có
  private solution mới được đưa vào bài đánh giá.
- Production migration không seed nội dung. Nếu chưa có câu phù hợp, API trả
  `NO_VERIFIED_QUESTION` và danh sách rỗng thay vì tự sinh câu hoặc nguồn giả.
- Selection baseline `approved-filtered-v1` lọc theo môn, dạng câu và dải độ khó;
  câu ít được học sinh làm hơn đứng trước. Mastery, 70/20/10 và vector retrieval
  được để lại cho Adaptive Retrieval sau khi có dữ liệu đã duyệt.
- Assessment lưu chính xác question revision đã phát. Client phải gửi đủ một câu
  trả lời cho mỗi item. `submission_id` làm khóa idempotency: gửi lại cùng khóa trả
  kết quả cũ; khóa khác sau khi đã nộp trả conflict.
- Chấm rule-first: MCQ và trả lời ngắn chấm đúng/sai; TRUE/FALSE chấm tỷ lệ mệnh
  đề đúng và có thể trả `PARTIAL`. Số thập phân trả lời ngắn chấp nhận dấu `.` hoặc
  `,` và dùng numeric tolerance do người duyệt cấu hình.
- ESSAY và READING_COMPREHENSION không được tự gán một đáp án duy nhất. Hai dạng
  này trả `PENDING_REVIEW`, mở rubric sau submit và không cộng vào điểm tự động.
- Pre-submit contract không chứa private answer hoặc explanation. Sau submit, API
  trả solution snapshot của đúng revision, ghi attempt, `learning.attempted` và
  audit event trong cùng transaction.

## Hệ quả

- Đường phát đề không thể làm lộ đáp án qua response contract hoặc query chọn câu.
- Kết quả chấm có thể lặp lại, giải thích và kiểm thử mà chưa phụ thuộc LLM.
- Trước khi có nội dung thật, ingestion/reviewer phải tạo source hợp lệ và publish
  revision `APPROVED`; Assessment cố ý trả rỗng nếu kho chưa sẵn sàng.
- Teacher review, mastery update worker, adaptive RAG và publisher cho learning
  event là các nhóm triển khai tiếp theo, không phải hành vi ngầm của Assessment v1.
