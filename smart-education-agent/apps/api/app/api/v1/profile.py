"""
Profile API endpoints — /api/v1/profile

Handles user profile CRUD operations, all protected by JWT auth.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from supabase import create_client

from app.core.config import settings
from app.core.security import get_current_user, AuthenticatedUser

router = APIRouter(prefix="/api/v1/profile", tags=["Profile"])

# Supabase admin client (server-side, uses service role key)
_supabase = None


def get_supabase():
    global _supabase
    if _supabase is None:
        _supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return _supabase


# ── Pydantic Models ────────────────────────────────────────────────


class ProfileResponse(BaseModel):
    id: str
    email: str
    full_name: str
    avatar_url: str | None = None
    grade_level: str | None = None
    primary_goal: str | None = None
    target_exam_group: str | None = None
    selected_subjects: list[str] = []
    daily_focus_target_minutes: int = 90
    study_time_preference: str | None = None
    is_onboarded: bool = False


class OnboardingData(BaseModel):
    full_name: str
    grade_level: str
    primary_goal: str
    target_exam_group: str | None = None
    selected_subjects: list[str] = []
    study_time_preference: str = "morning"
    daily_focus_target_minutes: int = 90


class ProfileUpdate(BaseModel):
    full_name: str | None = None
    grade_level: str | None = None
    primary_goal: str | None = None
    target_exam_group: str | None = None
    selected_subjects: list[str] | None = None
    study_time_preference: str | None = None
    daily_focus_target_minutes: int | None = None


# ── Endpoints ──────────────────────────────────────────────────────


@router.get("/me", response_model=ProfileResponse)
async def get_my_profile(
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Get the current user's profile."""
    sb = get_supabase()
    result = sb.table("profiles").select("*").eq("id", user.user_id).execute()

    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hồ sơ người dùng chưa được tạo.",
        )

    return ProfileResponse(**result.data[0])


@router.post("/onboarding", response_model=ProfileResponse)
async def save_onboarding(
    data: OnboardingData,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Save onboarding data and mark profile as onboarded."""
    sb = get_supabase()

    update_data = data.model_dump(exclude_none=True)
    update_data["is_onboarded"] = True

    result = (
        sb.table("profiles")
        .update(update_data)
        .eq("id", user.user_id)
        .execute()
    )

    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ để cập nhật.",
        )

    return ProfileResponse(**result.data[0])


@router.put("/me", response_model=ProfileResponse)
async def update_profile(
    data: ProfileUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Update the current user's profile."""
    sb = get_supabase()

    update_data = data.model_dump(exclude_none=True)
    if not update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không có dữ liệu để cập nhật.",
        )

    result = (
        sb.table("profiles")
        .update(update_data)
        .eq("id", user.user_id)
        .execute()
    )

    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ để cập nhật.",
        )

    return ProfileResponse(**result.data[0])
