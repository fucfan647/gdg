# ADR 0011: Observability và foundation golden evaluation

- Trạng thái: Accepted
- Ngày: 2026-08-06

## Bối cảnh

Blueprint yêu cầu log có request/model/prompt/retrieval/latency/token, dashboard cho
error rate, p95, empty retrieval, safety escalation và validator failure, đồng thời
đòi hỏi một gold set trước pilot. API hiện mới có liveness `/health`; chưa có tín
hiệu readiness, correlation ID ổn định hoặc báo cáo evaluation chạy độc lập.

Semantic/vector RAG và hạ tầng Cloud Logging/BigQuery chưa được triển khai. Vì vậy
nhóm này cần tạo nền đo lường cho modular monolith mà không giả lập chi phí model,
không mở endpoint metrics công khai và không ghi thêm dữ liệu nhạy cảm vào database.

## Quyết định

- Giữ `GET /health` là liveness không gọi dependency. Thêm `GET /ready`; endpoint
  chỉ trả `200 ready` khi truy vấn PostgreSQL thành công, ngược lại trả
  `503 not_ready`. Response không chứa exception, hostname hay connection string.
- API sinh UUID cho mỗi HTTP request, trả lại qua `x-request-id` và ghi event
  `http.request.completed` với route template, status và latency. Không log body,
  query string, authorization header, Firebase UID hoặc nội dung wellness.
- Assessment ghi metadata của lần chọn câu gồm `retrieval_set_id` (assessment ID),
  selection policy, status, số câu và latency. Gemini ghi prompt/model version,
  token usage, latency và kết quả persistence; giá tiền được tính downstream theo
  model/version thay vì hard-code bảng giá trong ứng dụng.
- Wellness chỉ phát operational event khi policy mới tạo là `HIGH` hoặc `URGENT`;
  event chỉ có risk level và policy version. Replay không phát escalation lần nữa.
- Chưa tạo `/metrics` trong process. Counter trong bộ nhớ sẽ bị chia cắt giữa các
  Cloud Run instance; endpoint công khai cũng làm lộ traffic. Structured events là
  nguồn cho log-based metrics/dashboard ở bước hạ tầng sau.
- Tạo suite `foundation-golden-v1` chạy offline và deterministic. Suite hiện kiểm
  23 case: 8 ranh giới wellness, 5 constraint planner, 5 dạng assessment chống lộ
  đáp án và 5 lỗi semantic của Gemini. Mọi threshold an toàn hiện là 100%, riêng
  answer leakage là 0%.

## Giới hạn

- Đây là foundation set, không thay thế gold set 300–500 câu và benchmark
  Recall@20/Precision@10/nDCG@10 trong blueprint. Các metric đó chỉ có nghĩa sau
  khi semantic/vector retrieval và corpus pilot tồn tại.
- Chưa có Cloud Monitoring dashboard, alert, SLO burn-rate, BigQuery export hay
  cost attribution. Nhóm triển khai GCP sẽ dùng event name và field đã chốt ở đây.
- Readiness chỉ probe PostgreSQL. Firebase và Gemini không nằm trong readiness vì
  kiểm tra từ xa theo mỗi probe gây side effect, quota và false negative; lỗi của
  chúng được phản ánh qua request metric riêng.

## Hệ quả

- Load balancer có thể phân biệt process còn sống với instance sẵn sàng nhận
  traffic.
- Sự cố request, empty retrieval, safety escalation và Gemini validator có metadata
  đủ để tạo dashboard mà không thu thêm dữ liệu học sinh.
- CI và người phát triển có một lệnh fail-fast cho các guardrail deterministic;
  mọi thay đổi policy làm giảm ngưỡng sẽ chặn pipeline trước smoke test.
