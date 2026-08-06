# ADR 0003: Xác thực và ranh giới dữ liệu

- Status: Accepted
- Date: 2026-08-06

## Bối cảnh

Blueprint yêu cầu giảm thiểu dữ liệu nhạy cảm, giữ secret ở server và khuyến nghị
Firebase Authentication hoặc Identity Platform. Bản scaffold hiện chỉ lưu hồ sơ
học tập ẩn danh; endpoint tạo hồ sơ chưa có authentication hoặc rate limit.

## Đề xuất

- Dùng Firebase Authentication/Identity Platform và xác thực ID token tại API.
- Không cung cấp API đọc, sửa hoặc xóa hồ sơ trước khi kiểm tra ownership ở server.
- Endpoint ghi dữ liệu không xác thực chỉ được dùng khi phát triển local; không
  deploy public theo trạng thái hiện tại.
- Trước môi trường pilot, mọi endpoint ghi phải có authentication, rate limit và
  audit log phù hợp.
- Không thu tên, email, nhật ký cảm xúc hoặc dữ liệu wellness nếu chưa có mục đích,
  thời hạn lưu và quyền truy cập được duyệt.
- Không đưa API key hoặc Gemini credential xuống trình duyệt.

## Lý do

- Ownership check ngăn truy cập chéo hồ sơ học sinh.
- Data minimization giảm thiệt hại nếu dữ liệu bị lộ.
- Giới hạn endpoint public tránh spam và ghi dữ liệu không kiểm soát.

## Hệ quả

- Authentication là cổng bắt buộc trước API hồ sơ đầy đủ và trước deployment
  public.
- Cần thiết kế luồng liên kết hồ sơ ẩn danh local hiện tại với user đã xác thực,
  hoặc xóa dữ liệu local và tạo lại sau khi đăng nhập.
