# user_routes.py
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from database import get_db
from models import User, MinuteGrant, MinuteUsage, AdminAction
from auth_utils import get_current_user  # ✅ do NOT modify auth_utils


router = APIRouter(tags=["auth", "users"])


# --------------------------
# Pydantic Schemas
# --------------------------

class MeResponse(BaseModel):
    id: str
    email: EmailStr
    full_name: Optional[str] = None
    role: str
    status: str
    current_plan: Optional[str] = None
    cancel_at_period_end: Optional[bool] = False
    created_at: datetime

    remaining_seconds: int
    remaining_minutes: float

    class Config:
        from_attributes = True  # pydantic v2 / orm_mode equivalent


class UpdateMeRequest(BaseModel):
    full_name: Optional[str] = None


class DeleteRequestPayload(BaseModel):
    reason: Optional[str] = None


# --------------------------
# Helper: compute remaining minutes
# --------------------------

def compute_remaining_time(db: Session, user: User) -> tuple[int, float]:
    """Return (remaining_seconds, remaining_minutes_float)."""

    now = datetime.utcnow()

    # Total granted minutes -> seconds
    total_granted_seconds = (
        db.query(
            func.coalesce(func.sum(MinuteGrant.minutes * 60), 0)  # minutes -> seconds
        )
        .filter(
            MinuteGrant.user_id == user.id,
            or_(MinuteGrant.expires_at.is_(None), MinuteGrant.expires_at > now),
        )
        .scalar()
    )

    # Total used seconds
    total_used_seconds = (
        db.query(func.coalesce(func.sum(MinuteUsage.seconds_used), 0))
        .filter(MinuteUsage.user_id == user.id)
        .scalar()
    )

    remaining_seconds = max(int(total_granted_seconds - total_used_seconds), 0)
    remaining_minutes = remaining_seconds / 60.0

    return remaining_seconds, remaining_minutes


# --------------------------
# GET /auth/me
# --------------------------

@router.get("/auth/me", response_model=MeResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return current authenticated user's profile + remaining minutes.
    """
    remaining_seconds, remaining_minutes = compute_remaining_time(db, current_user)

    return MeResponse(
        id=str(current_user.id),
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        status=current_user.status,
        current_plan=current_user.current_plan,
        cancel_at_period_end=current_user.cancel_at_period_end,
        created_at=current_user.created_at,
        remaining_seconds=remaining_seconds,
        remaining_minutes=remaining_minutes,
    )


# --------------------------
# PATCH /users/me
# --------------------------

@router.patch("/users/me", response_model=MeResponse)
def update_me(
    payload: UpdateMeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Update current user's profile (currently only full_name).
    Extend later with language prefs, etc.
    """
    data = payload.dict(exclude_unset=True)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields provided to update.",
        )

    if "full_name" in data and data["full_name"] is not None:
        current_user.full_name = data["full_name"].strip()

    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    remaining_seconds, remaining_minutes = compute_remaining_time(db, current_user)

    return MeResponse(
        id=str(current_user.id),
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        status=current_user.status,
        current_plan=current_user.current_plan,
        cancel_at_period_end=current_user.cancel_at_period_end,
        created_at=current_user.created_at,
        remaining_seconds=remaining_seconds,
        remaining_minutes=remaining_minutes,
    )


# --------------------------
# POST /auth/logout
# --------------------------

@router.post("/auth/logout", status_code=status.HTTP_200_OK)
def logout(
    current_user: User = Depends(get_current_user),
):
    """
    Logout endpoint for JWT-based auth.

    With stateless JWT, real "logout" is handled on the frontend by deleting
    the stored token. This endpoint exists so the frontend has something to hit
    and so we can later add token blacklists / refresh-token revocation
    without changing the frontend.
    """
    return {"detail": "Logged out. Please discard your token on the client."}


# --------------------------
# POST /users/me/delete-request
# --------------------------

@router.post("/users/me/delete-request", status_code=status.HTTP_202_ACCEPTED)
def request_account_deletion(
    payload: DeleteRequestPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    User-initiated deletion request (GDPR-style).

    We don't physically delete here. We log an AdminAction so admins can see it
    and optionally process / approve later.
    """

    details: dict = {
        "initiated_by": "user",
    }
    if payload.reason:
        details["reason"] = payload.reason

    action = AdminAction(
        admin_user_id=None,  # user-initiated, no admin
        target_user_id=current_user.id,
        action_type="user_delete_request",
        details=details,
    )
    db.add(action)
    db.commit()

    return {"detail": "Deletion request submitted."}


# --------------------------
# DELETE /users/me
# --------------------------

@router.delete("/users/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Soft-delete the current user account.

    - Sets status='deleted'
    - Sets deleted_at timestamp
    - Logs an AdminAction

    Because we're using SoftDeleteMixin and ON DELETE CASCADE on FKs,
    you can later decide whether to hard-delete in a background job.
    """

    # If already deleted, just no-op
    if current_user.status == "deleted" or current_user.deleted_at is not None:
        return

    current_user.status = "deleted"
    current_user.deleted_at = datetime.utcnow()

    # log admin action with initiator = user
    action = AdminAction(
        admin_user_id=None,
        target_user_id=current_user.id,
        action_type="user_self_deleted",
        details={"initiated_by": "user"},
    )

    db.add(current_user)
    db.add(action)
    db.commit()
    # 204 – no content returned
