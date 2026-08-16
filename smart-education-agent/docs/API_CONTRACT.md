# API Contract (/api/v1)

## Endpoints

### Auth & User Profile
- `GET /api/v1/profile/me`: Lấy thông tin hồ sơ người dùng hiện tại
- `POST /api/v1/profile/onboarding`: Lưu thông tin hoàn tất onboarding
- `PUT /api/v1/profile/me`: Cập nhật thông tin cá nhân

### Check-in
- `GET /api/v1/checkin/today`: Lấy trạng thái check-in hôm nay
- `POST /api/v1/checkin`: Gửi đánh giá check-in 3 bước (tâm trạng, năng lượng, mức căng thẳng)

### Habits
- `GET /api/v1/habits`: Danh sách thói quen của người dùng
- `POST /api/v1/habits`: Tạo thói quen mới
- `POST /api/v1/habits/{id}/toggle`: Bật/tắt hoàn thành thói quen trong ngày

### Schedule
- `GET /api/v1/schedule/week`: Lấy lịch học theo tuần
- `POST /api/v1/schedule`: Thêm ca học mới
- `PATCH /api/v1/schedule/{id}`: Cập nhật trạng thái ca học

### Analytics & AI Insights
- `GET /api/v1/analytics/summary`: Dữ liệu phân tích tiến độ, điểm số, thói quen
- `POST /api/v1/ai/insight`: Yêu cầu AI Agent phân tích nhịp sinh học và đề xuất lịch học phù hợp
