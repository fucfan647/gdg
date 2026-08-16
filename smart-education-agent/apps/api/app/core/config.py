"""
Application configuration loaded from environment variables.
"""
import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    """Central configuration for the API service."""

    # Supabase
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    SUPABASE_JWT_SECRET: str = os.getenv("SUPABASE_JWT_SECRET", "")

    # CORS — allowed frontend origins
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000")

    # Gemini AI
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

    @property
    def cors_origins(self) -> list[str]:
        """Parse FRONTEND_URL into a list (supports comma-separated origins)."""
        origins = [o.strip() for o in self.FRONTEND_URL.split(",") if o.strip()]
        return origins or ["http://localhost:3000"]


settings = Settings()
