# ADR 0005: Planner hằng ngày deterministic cho MVP

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Blueprint yêu cầu backend kiểm soát ràng buộc lịch thay vì để LLM trực tiếp quyết
định hoặc ghi dữ liệu. Hồ sơ hiện mới có điểm hiện tại, điểm mục tiêu, múi giờ,
khung giờ rảnh và khung giờ ngủ; chưa có mastery, lịch học cố định, wellness state
hoặc kho câu hỏi đã kiểm duyệt.

## Quyết định

- Xây Planner v1 deterministic trước khi tích hợp Gemini.
- Planner chỉ dùng dữ liệu hồ sơ đã xác thực và một ngày lập lịch bắt buộc; client
  có thể đặt trần số phút học nhưng không thể vượt khả năng của các khung giờ.
- Mỗi block dài 25–50 phút; nghỉ 10 phút giữa các block và 15 phút sau mỗi hai
  block khi còn block tiếp theo trong cùng khung giờ.
- Không xếp block vào khung giờ ngủ. Không môn nào chiếm quá 55% khi kế hoạch có
  từ hai block và ít nhất 10% thời gian được đánh dấu ôn lặp lại.
- Mức ưu tiên môn lấy từ khoảng cách `target_score - current_score`, chặn dưới 0.
  Planner không tạo topic/skill cụ thể khi taxonomy và nội dung chưa được duyệt.
- Kế hoạch được lưu versioned trong PostgreSQL. Mỗi học sinh/ngày chỉ có một bản
  hiện hành; tạo lại kế hoạch sẽ giữ bản cũ và tăng version.
- API yêu cầu Firebase ID token và chỉ đọc/ghi kế hoạch của chính chủ hồ sơ.

## Hệ quả

- Kết quả có thể giải thích, kiểm thử và dùng làm baseline khi đánh giá Gemini.
- Planner v1 chưa phản ứng theo mastery, attempts, lịch trường học hay wellness;
  các dữ liệu đó phải được bổ sung ở các ADR và giai đoạn sau.
- Khi Gemini được nối vào, output của model vẫn phải qua cùng contract và semantic
  validator; model không thay thế constraint planner.
