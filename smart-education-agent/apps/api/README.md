# Backend API Service (FastAPI)

Dịch vụ Backend xây dựng bằng **FastAPI** theo kiến trúc Modular Monolith.

## Cấu trúc dự kiến

```text
apps/api/
├── app/
│   ├── api/
│   │   └── v1/
│   │       ├── auth.py
│   │       ├── profile.py
│   │       ├── checkin.py
│   │       ├── habits.py
│   │       ├── schedule.py
│   │       ├── analytics.py
│   │       └── ai_insight.py
│   ├── core/
│   │   ├── config.py
│   │   └── security.py
│   ├── db/
│   │   ├── session.py
│   │   └── models.py
│   └── services/
│       └── gemini_advisor.py
├── tests/
├── requirements.txt
└── main.py
```
