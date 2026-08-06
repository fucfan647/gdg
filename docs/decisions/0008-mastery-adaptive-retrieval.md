# ADR 0008: Fractional Elo mastery và adaptive retrieval 70/20/10

- Status: Accepted
- Date: 2026-08-06
- Supersedes: phần selection baseline trong ADR 0006

## Bối cảnh

Assessment v1 chọn câu hỏi `APPROVED` theo môn, dạng, độ khó và số lần đã làm,
nhưng chưa dùng learning evidence của từng skill. Blueprint yêu cầu mastery memory
gồm xác suất, độ bất định, lần gặp gần nhất và model version; bộ chọn bài ưu tiên
70% lỗ hổng, 20% ôn giãn cách và 10% khám phá. Kho hiện có canonical skill links
nhưng chưa có embeddings hoặc taxonomy error tags đã kiểm duyệt.

## Quyết định

- PostgreSQL giữ `mastery_states` theo khóa `(student_id, skill_id)` và append-only
  `mastery_events`. Mỗi state có subject, probability, uncertainty, evidence count,
  last seen và model version `elo-fractional-v1`.
- Attempt đã chấm tự động cung cấp evidence score 0..1. Công thức Elo online dùng
  probability hiện tại làm expected score, learning rate giảm theo skill weight và
  độ bất định. Vì nhận score liên tục nên TRUE/FALSE đúng một phần không bị ép
  thành nhãn đúng/sai. Giá trị bị chặn trong 0.05..0.98; uncertainty giảm dần nhưng
  không dưới 0.05.
- ESSAY và READING_COMPREHENSION đang `PENDING_REVIEW` không cập nhật mastery.
  Khi có teacher grading, score đã duyệt phải đi qua cùng một mastery event, không
  được suy đoán từ LLM hoặc rubric chưa chấm.
- Mastery update, attempt, `learning.attempted` và assessment submit nằm trong một
  transaction. `submission_id` ngăn replay tạo evidence lần hai; advisory lock
  theo student/skill tuần tự hóa hai submission đồng thời.
- Selection policy `mastery-70-20-10-v1` chỉ xét revision `APPROVED` qua filter
  hiện có. `TARGET` chọn skill có probability dưới 0.70, `REVIEW` chọn skill từ
  0.70 trở lên với evidence cũ hơn, `EXPLORE` chọn skill chưa có state. Với 10 câu,
  quota là 7/2/1; bài nhỏ dùng rounding nhưng giữ cả ba bucket khi có thể.
- Câu hỏi nhiều skill cập nhật mastery cho tất cả skill theo weight. Khi retrieval
  cần một skill đại diện, policy dùng skill có weight cao nhất; nếu bằng nhau dùng
  `skill_id` để kết quả deterministic.
- Khi một bucket thiếu ứng viên, hệ thống lấy câu còn lại ít được làm hơn và gắn
  `BACKFILL`; response trả bucket, mastery probability và lý do chọn. Không đổi
  nhãn backfill thành target để làm đẹp tỷ lệ.
- API `GET /v1/mastery` chỉ đọc state của Firebase UID hiện tại, có thể lọc theo
  môn. UI hiển thị probability, uncertainty và evidence count sau mỗi submission.
- Giai đoạn này là adaptive metadata retrieval, chưa phải semantic/vector RAG.
  Embedding, pgvector/Vector Search, error-tag taxonomy và empirical IRT chỉ được
  thêm sau khi ingestion/indexing và evaluation set tương ứng tồn tại.

## Hệ quả

- Mỗi câu được chọn có lý do kiểm tra được và mastery thay đổi deterministic từ
  score đã lưu, không phụ thuộc LLM.
- Học sinh mới vẫn nhận bài bằng EXPLORE/BACKFILL; sau attempt tự động, bài tiếp
  theo bắt đầu ưu tiên skill yếu.
- Model đơn giản này là baseline cho A/B test. Việc thay công thức phải dùng model
  version mới và migration/replay có kiểm soát, không sửa lịch sử event.
