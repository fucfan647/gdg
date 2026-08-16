"""
FastAPI Backend Entrypoint - Smart Education Agent API (/api/v1)
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.v1.profile import router as profile_router
from app.api.v1.checkin import router as checkin_router

app = FastAPI(
    title="Smart Education Agent API",
    version="1.0.0",
    docs_url="/docs",
    openapi_url="/openapi.json"
)

# CORS — restrict to configured frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Mount API routers
app.include_router(profile_router)
app.include_router(checkin_router)


@app.get("/api/v1/health")
def health_check():
    return {"status": "ok", "service": "Smart Education Agent API"}
