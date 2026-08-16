"""
Daily Check-in API endpoints — /api/v1/checkin

Handles recording and retrieving student mood, energy, and stress status.
"""
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from supabase import create_client

from app.core.config import settings
from app.core.security import get_current_user, AuthenticatedUser

router = APIRouter(prefix="/api/v1/checkin", tags=["Check-in"])

_supabase = None


def get_supabase():
    global _supabase
    if _supabase is None:
        _supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return _supabase


# ── Pydantic Models ────────────────────────────────────────────────


class CheckinResponse(BaseModel):
    id: str
    user_id: str
    checkin_date: str
    mood_score: int
    energy_score: int
    stress_level: int
    note: str | None = None
    created_at: str | None = None
    updated_at: str | None = None


class CheckinInput(BaseModel):
    mood_score: int = Field(..., ge=1, le=5, description="1 (Rất mệt) to 5 (Rất hào hứng)")
    energy_score: int = Field(..., ge=1, le=5, description="1 (Cạn kiệt) to 5 (Đỉnh cao)")
    stress_level: int = Field(..., ge=1, le=5, description="1 (Thư thái) to 5 (Kiệt quệ)")
    note: str | None = Field(None, max_length=500, description="Ghi chú thêm")


# ── Endpoints ──────────────────────────────────────────────────────


@router.get("/today", response_model=CheckinResponse | None)
async def get_today_checkin(
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Retrieve today's check-in status for the authenticated student."""
    sb = get_supabase()
    today_str = str(date.today())

    result = (
        sb.table("daily_checkins")
        .select("*")
        .eq("user_id", user.user_id)
        .eq("checkin_date", today_str)
        .execute()
    )

    if not result.data:
        return None

    row = result.data[0]
    return CheckinResponse(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        checkin_date=str(row["checkin_date"]),
        mood_score=int(row["mood_score"]),
        energy_score=int(row["energy_score"]),
        stress_level=int(row["stress_level"]),
        note=row.get("note"),
        created_at=str(row.get("created_at")),
        updated_at=str(row.get("updated_at")),
    )


@router.post("", response_model=CheckinResponse)
async def submit_checkin(
    data: CheckinInput,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Submit or update today's check-in."""
    sb = get_supabase()
    today_str = str(date.today())

    payload = {
        "user_id": user.user_id,
        "checkin_date": today_str,
        "mood_score": data.mood_score,
        "energy_score": data.energy_score,
        "stress_level": data.stress_level,
        "note": data.note.strip() if data.note else None,
    }

    result = (
        sb.table("daily_checkins")
        .upsert(payload, on_conflict="user_id,checkin_date")
        .select()
        .execute()
    )

    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Không thể lưu thông tin check-in.",
        )

    row = result.data[0]
    return CheckinResponse(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        checkin_date=str(row["checkin_date"]),
        mood_score=int(row["mood_score"]),
        energy_score=int(row["energy_score"]),
        stress_level=int(row["stress_level"]),
        note=row.get("note"),
        created_at=str(row.get("created_at")),
        updated_at=str(row.get("updated_at")),
    )
