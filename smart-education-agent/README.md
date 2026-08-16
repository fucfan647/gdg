# Smart Education Agent

Gia sư AI cá nhân hóa & Nền tảng quản lý học tập thông minh hỗ trợ ôn thi THPT Quốc gia và phát triển thói quen học tập bền bỉ.

## Cấu trúc thư mục Monorepo

```text
smart-education-agent/
├── apps/
│   ├── web/           # Ứng dụng Frontend (React + Vite + TypeScript + Tailwind CSS)
│   └── api/           # Backend API Service (FastAPI + PostgreSQL + SQLAlchemy)
├── packages/
│   ├── shared/        # Các kiểu dữ liệu (Types), hằng số (Constants), tiện ích dùng chung
│   └── ui/            # Thư viện thành phần giao diện & Design Tokens dùng chung
├── docs/              # Tài liệu kiến trúc, Database Schema, API Contracts
├── PROJECT_CONTEXT.md # Bối cảnh và phạm vi MVP dự án
└── README.md          # Hướng dẫn dự án
```

## Các phân hệ chính (Frontend Features)

- **Auth (`apps/web/src/features/auth`)**: Đăng nhập qua Google OAuth.
- **Onboarding (`apps/web/src/features/onboarding`)**: Thiết lập mục tiêu ôn thi, khối thi và môn học quan tâm.
- **Dashboard (`apps/web/src/features/dashboard`)**: Tổng quan tiến độ, timeline học tập và lời chào theo buổi.
- **Check-in (`apps/web/src/features/checkin`)**: Khảo sát nhịp sinh học, tâm trạng & năng lượng hàng ngày.
- **Schedule (`apps/web/src/features/schedule`)**: Lịch học theo tuần dạng lưới giờ và đề xuất ca học AI.
- **Habits (`apps/web/src/features/habits`)**: Quản lý thói quen ôn luyện đều đặn.
- **Analytics (`apps/web/src/features/analytics`)**: Phân tích điểm số, thời gian học và mối tương quan thói quen.
- **Profile (`apps/web/src/features/profile`)**: Thông tin cá nhân, huy hiệu và mục tiêu điểm thi THPT.
