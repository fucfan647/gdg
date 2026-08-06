# ADR 0010: Wellness rule-first và safety guardrail

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Blueprint yêu cầu phát hiện quá tải trước khi lập lịch hoặc gọi LLM, giảm tải theo
mức rủi ro và dừng hoạt động học khi có tín hiệu an toàn khẩn cấp. Dữ liệu wellness
nhạy cảm hơn dữ liệu học thuật nên cần đồng ý rõ ràng, thời hạn lưu ngắn và đường
xóa độc lập. Blueprint quy định các điều kiện HIGH/URGENT và khoảng giảm tải,
nhưng không chốt ngưỡng MEDIUM hoặc số ngày lưu cụ thể.

## Quyết định

### Input và consent

- `POST /v1/wellness/check-ins` chỉ nhận các trường có cấu trúc: mood, stress,
  energy, giờ ngủ, triệu chứng thể chất ảnh hưởng học, số buổi bỏ lỡ, tải dự
  kiến/thực tế và loại lo ngại an toàn tức thời. Contract strict không nhận nhật
  ký hoặc free text; Gemini không đọc và không phân loại check-in.
- Mỗi lần ghi cần `accepted=true` với `wellness-consent-v1`. Học sinh có thể gọi
  `GET /v1/wellness/check-ins/export` để xuất các record còn hiệu lực hoặc gọi
  `DELETE /v1/wellness/check-ins` để rút đồng ý và xóa toàn bộ check-in; hành động
  này ghi audit nhưng không giữ lại nội dung đã xóa.
- Record hết hạn sau 14 ngày. Đây là quyết định triển khai của MVP vì blueprint
  chỉ yêu cầu TTL ngắn. API xóa record hết hạn khi khởi động và mỗi giờ.
- `request_id` và SHA-256 của input tạo idempotency: cùng ID/cùng input được replay,
  cùng ID/khác input trả conflict. Audit chỉ lưu loại event và resource ID, không
  sao chép tín hiệu wellness.

### Policy deterministic

- `wellness-rules-v1` chạy hoàn toàn ở backend trước planner, assessment hoặc LLM.
  Không suy ra khủng hoảng từ từ khóa, không chẩn đoán sức khỏe.
- `HIGH` theo đúng blueprint khi có ít hơn 6 giờ ngủ; stress từ 4 và energy tối đa
  2; triệu chứng thể chất ảnh hưởng học; bỏ lỡ ít nhất 2 buổi trong 3 ngày; hoặc
  tải thực tế lớn hơn 120% kế hoạch. Policy giữ tối đa 50% tải, chuyển toàn bộ
  block còn lại thành ôn nhẹ và chỉ cho assessment foundation/review.
- `MEDIUM` giữ 80% tải và đổi block cuối thành ôn nhẹ. Do blueprint chưa chốt
  ngưỡng, MVP dùng một trong các tín hiệu: ngủ từ 6 đến dưới 7 giờ, stress từ 3,
  energy tối đa 3, mood tối đa 2, bỏ lỡ đúng 1 buổi, hoặc tải thực tế trên kế hoạch
  nhưng không vượt 120%. Các ngưỡng này phải được chuyên gia phê duyệt lại trước
  production và thay đổi phải tăng policy version.
- `LOW` giữ 100% tải. `URGENT` chỉ đến từ lựa chọn có cấu trúc về tự hại/tự sát,
  bạo lực/không an toàn hoặc cấp cứu y tế; planner trả zero block, assessment trả
  `WITHHELD_FOR_SAFETY`, advisor không gọi Gemini.
- Block bình thường vẫn tối thiểu 25 phút; block đã bị wellness cap có thể còn
  15–24 phút để giữ một quick win ngắn thay vì xóa toàn bộ phiên học.

### Safety response

- URGENT luôn ưu tiên hướng dẫn an toàn: dừng học, ở cạnh người lớn đáng tin cậy,
  rời nguy cơ nếu an toàn và liên hệ dịch vụ khẩn cấp địa phương khi nguy hiểm tức
  thời. Response chỉ hỏi một câu ngắn về an toàn hiện tại.
- Không hard-code số điện thoại chưa được xác minh. Danh bạ theo quốc gia/khu vực
  chỉ được thêm sau khi có nguồn được kiểm chứng và quy trình cập nhật.
- HIGH dùng assessment mix 80% foundation/appropriate challenge, 20% review, 0%
  explore/stretch và giới hạn difficulty tối đa 3. MEDIUM tiếp tục adaptive policy
  chuẩn sau khi planner đã giảm tải.

## Không thuộc phạm vi

- Chẩn đoán y khoa/tâm lý, keyword crisis detection, chatbot khủng hoảng hoặc gửi
  thông báo cho người khác.
- Hotline theo vị trí, dashboard cho phụ huynh/chuyên gia, clinical validation và
  quyết định tuân thủ pháp lý production.
- Đưa raw wellness signal vào prompt Gemini, analytics event hoặc vector store.

## Hệ quả

- Mọi đường tạo công việc học đều chịu cùng một gate trước AI, nên output model
  không thể ghi đè quyết định an toàn.
- Planner và assessment có thể thay đổi khi check-in mới nhất cùng ngày thay đổi;
  plan lưu check-in ID/policy version để truy vết, còn xóa check-in sẽ đặt reference
  đó về null.
- TTL 14 ngày và ngưỡng MEDIUM là lựa chọn MVP có version, không phải kết luận lâm
  sàng. Cần review chuyên gia và kiểm thử vận hành trước khi mở cho người học thật.
