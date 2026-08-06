# ADR 0009: Gemini làm lớp cố vấn có kiểm soát

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Planner deterministic và mastery `elo-fractional-v1` đã tạo được dữ liệu học tập
có thể kiểm tra, nhưng phản hồi hiện tại chưa giải thích cách bắt đầu từng block
hoặc kết nối mục tiêu ngắn hạn của học sinh với khoảng cách điểm và skill yếu.
Blueprint yêu cầu Gemini hỗ trợ tutor/planner, đồng thời không được để LLM thay
thế policy lịch học, tự phát hành nội dung hoặc biến suy đoán thành learning state.

## Quyết định

### Vai trò và công nghệ

- API dùng server-side SDK `@google/genai` 2.16.0. API key chỉ tồn tại trong biến
  `GEMINI_API_KEY` của backend; browser không nhận key và không gọi Gemini trực
  tiếp. `GEMINI_MODEL` mặc định là stable ID `gemini-3.6-flash` và được lưu trên
  mỗi recommendation cùng model version thực tế do API trả về.
- Endpoint `POST /v1/agent/recommendations` là một advisor overlay. Gemini được
  xếp trọng tâm, giải thích block và đưa coaching prompt; không được đổi thời gian,
  thời lượng, môn, activity hoặc method của kế hoạch deterministic.
- Prompt version là `gemini-advisor-v1`. Thay đổi hành vi prompt phải dùng version
  mới để recommendation đã lưu vẫn truy vết được.

### Dữ liệu vào và quyền riêng tư

- Backend tự tải hồ sơ, kế hoạch hiện hành và mastery theo Firebase UID; client
  chỉ gửi `request_id`, `date` và `learning_goal`.
- Snapshot gửi Gemini chỉ có grade, timezone, năm thi, khoảng cách điểm từng môn,
  plan/block học thuật và mastery. Không gửi Firebase UID, student ID, tên, email,
  khung ngủ hoặc khung giờ rảnh.
- Kế hoạch ngày phải tồn tại trước. Vì vậy AI nhận đúng plan version mà response
  tham chiếu, thay vì tự tạo lịch từ mô tả tự do.

### Structured output và quality gate

- SDK yêu cầu JSON bằng `responseMimeType: application/json` và
  `responseJsonSchema` sinh từ Zod contract. Backend vẫn parse JSON và Zod lần nữa;
  schema chỉ cho bốn phần: `focus_topics`, `plan_commentary`, `tutor_message` và
  `assumptions`.
- Contract không có trường đổi lịch, question ID, đáp án, URL hay lệnh ghi database.
  `focus_topics` chỉ dùng ba evidence basis: `MASTERY`, `GOAL_GAP`, `PLAN`.
- Semantic gate đối chiếu mọi subject với hồ sơ, skill với mastery và block với
  kế hoạch hiện hành; đồng thời cấm ID lặp, yêu cầu priority giảm dần và buộc
  evidence `MASTERY` có skill cụ thể. Output vi phạm trả `AI_INVALID_OUTPUT` và
  không được lưu.
- Gemini không tạo câu hỏi hay chọn revision. Assessment vẫn chỉ lấy canonical
  question `APPROVED` qua policy deterministic/adaptive hiện hành.

### Idempotency, lưu vết và lỗi

- `request_id` là UUID do client tạo. Backend băm SHA-256 toàn bộ academic context.
  Cặp `(student_id, request_id)` là duy nhất: cùng ID và cùng hash trả bản đã lưu
  với `replayed=true`; cùng ID nhưng khác input hoặc plan/mastery trả HTTP 409.
- PostgreSQL lưu context snapshot đã tối giản, structured output, plan ID/version,
  prompt version, requested model ID, returned model version và token usage. Giao
  dịch tạo mới đồng thời ghi audit event `agent.recommendation_created`.
- Endpoint giới hạn 3 yêu cầu/phút trên mỗi API instance. Lỗi kết nối/model trả
  `AI_PROVIDER_ERROR`; lỗi output trả `AI_INVALID_OUTPUT`; cả hai không tạo record.
- Hai request đồng thời cùng ID có thể cùng gọi model trước khi unique constraint
  phân xử, nhưng chỉ một record/audit event được tạo. Nếu chi phí duplicate thực tế
  đáng kể, bước tiếp theo là reservation trạng thái `PENDING` hoặc distributed lock;
  chưa thêm workflow đó khi chưa có số liệu vận hành.

## Không thuộc phạm vi

- Không có chat memory, tool/function calling, web grounding, vector RAG hoặc
  Gemini tự truy cập database.
- Không có chẩn đoán sức khỏe/tâm lý, điều chỉnh wellness hoặc escalation. Nhóm
  wellness sẽ có policy riêng trước khi đưa tín hiệu đó vào bất kỳ prompt nào.
- `GEMINI_API_BASE_URL` chỉ phục vụ isolated smoke test với stub cục bộ, không phải
  cấu hình failover production.

## Hệ quả

- Phản hồi có ích hơn văn bản template nhưng vẫn bị ràng buộc bởi state đã kiểm
  chứng; mọi khuyến nghị có model/prompt/plan snapshot để audit và đánh giá lại.
- API key, retry và validation tập trung tại backend. Web chỉ hiển thị response đã
  qua quality gate.
- Recommendation là ảnh chụp theo plan/mastery tại thời điểm tạo. Khi context đổi,
  client phải dùng `request_id` mới thay vì âm thầm tái sử dụng kết quả cũ.
