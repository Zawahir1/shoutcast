# usage_routes.py
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from database import get_db
from auth_utils import get_current_user
from models import (
    User,
    Plan,
    MinuteGrant,
    MinuteUsage,
    UsageDailyUser,
    TranslationSession,
)

router = APIRouter(prefix="", tags=["usage", "plans"])


# ---------------------------------------------------------
# Schemas
# ---------------------------------------------------------

class PlanPublicRead(BaseModel):
    id: int
    code: str
    name: str
    description: Optional[str]
    type: str
    minutes_total: int
    interval: Optional[str]
    price_cents: int
    currency: str

    class Config:
        orm_mode = True

class SubscriptionPlanBrief(BaseModel):
    id: int
    code: str
    name: str
    type: str
    minutes_total: int
    interval: Optional[str] = None
    price_cents: int
    currency: str

    class Config:
        from_attributes = True


class SubscriptionRead(BaseModel):
    id: int
    status: str
    started_at: datetime
    ends_at: Optional[datetime] = None
    external_ref: Optional[str] = None
    plan: SubscriptionPlanBrief

    class Config:
        from_attributes = True


class MyUsageSummary(BaseModel):
    granted_seconds: int
    used_seconds: int
    remaining_seconds: int
    remaining_minutes: int

    total_sessions: int
    total_sessions_this_month: int
    total_input_seconds: int
    total_input_seconds_this_month: int


class UsageHistoryEntry(BaseModel):
    date: datetime
    sessions_count: int
    total_input_seconds: int
    total_output_seconds: int

    class Config:
        orm_mode = True


# ---------------------------------------------------------
# GET /plans – public plans listing
# ---------------------------------------------------------

@router.get("/plans", response_model=List[PlanPublicRead])
def list_public_plans(
    db: Session = Depends(get_db),
) -> List[Plan]:
    """
    Public plans listing (only active plans).
    No auth required.
    """
    plans = (
        db.query(Plan)
        .filter(Plan.is_active.is_(True))
        .order_by(Plan.price_cents.asc())
        .all()
    )
    return plans

@router.get(
    "/plans/{plan_id}",
    response_model=PlanPublicRead,
)
def get_plan_detail(plan_id: int, db: Session = Depends(get_db)):
    plan = (
        db.query(Plan)
        .filter(Plan.id == plan_id, Plan.is_active.is_(True))
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return plan

@router.get(
    "/subscriptions/me",
    response_model=List[SubscriptionRead],
)
def get_my_subscriptions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    subs = (
        db.query(UserSubscription)
        .options(joinedload(UserSubscription.plan))
        .filter(UserSubscription.user_id == current_user.id)
        .order_by(UserSubscription.started_at.desc())
        .all()
    )
    return subs

# ---------------------------------------------------------
# GET /usage/me – current user usage summary (minutes etc.)
# ---------------------------------------------------------

@router.get("/usage/me", response_model=MyUsageSummary)
def get_my_usage(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MyUsageSummary:
    now = datetime.utcnow()

    # 1) Calculate remaining seconds from active grants
    # New logic: Sum(grant.minutes * 60 - grant.seconds_used)
    
    active_grants = (
        db.query(MinuteGrant)
        .filter(
            MinuteGrant.user_id == current_user.id,
            or_(
                MinuteGrant.expires_at.is_(None),
                MinuteGrant.expires_at > now,
            ),
        )
        .all()
    )
    
    total_remaining_seconds = 0
    total_active_granted_seconds = 0
    
    for grant in active_grants:
        g_total = grant.minutes * 60
        g_rem = max(g_total - grant.seconds_used, 0)
        total_remaining_seconds += g_rem
        total_active_granted_seconds += g_total

    remaining_seconds = total_remaining_seconds
    remaining_minutes = remaining_seconds // 60

    # 2) Lifetime usage for stats (optional, but good to keep)
    used_seconds = (
        db.query(func.coalesce(func.sum(MinuteUsage.seconds_used), 0))
        .filter(MinuteUsage.user_id == current_user.id)
        .scalar()
        or 0
    )
    
    # We report 'granted_seconds' as the total of CURRENT active grants to make the math look consistent 
    # if anyone tries to do granted - used = remaining (though used is lifetime, so it won't add up perfectly).
    # But for the UI, 'remaining_minutes' is the key.
    granted_seconds = total_active_granted_seconds

    # 3) KPI – sessions & durations
    first_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    total_sessions = (
        db.query(func.count(TranslationSession.id))
        .filter(
            TranslationSession.user_id == current_user.id,
            TranslationSession.deleted_at.is_(None),
        )
        .scalar()
        or 0
    )

    total_sessions_this_month = (
        db.query(func.count(TranslationSession.id))
        .filter(
            TranslationSession.user_id == current_user.id,
            TranslationSession.deleted_at.is_(None),
            TranslationSession.started_at >= first_of_month,
        )
        .scalar()
        or 0
    )

    total_input_seconds = (
        db.query(func.coalesce(func.sum(TranslationSession.total_input_seconds), 0))
        .filter(
            TranslationSession.user_id == current_user.id,
            TranslationSession.deleted_at.is_(None),
        )
        .scalar()
        or 0
    )

    total_input_seconds_this_month = (
        db.query(func.coalesce(func.sum(TranslationSession.total_input_seconds), 0))
        .filter(
            TranslationSession.user_id == current_user.id,
            TranslationSession.deleted_at.is_(None),
            TranslationSession.started_at >= first_of_month,
        )
        .scalar()
        or 0
    )

    return MyUsageSummary(
        granted_seconds=granted_seconds,
        used_seconds=used_seconds,
        remaining_seconds=remaining_seconds,
        remaining_minutes=remaining_minutes,
        total_sessions=total_sessions,
        total_sessions_this_month=total_sessions_this_month,
        total_input_seconds=total_input_seconds,
        total_input_seconds_this_month=total_input_seconds_this_month,
    )


# ---------------------------------------------------------
# GET /usage/me/history – daily breakdown for this user
# ---------------------------------------------------------

@router.get("/usage/me/history", response_model=List[UsageHistoryEntry])
def get_my_usage_history(
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    limit: int = Query(90, ge=1, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[UsageDailyUser]:
    """
    Per-day usage, based on usage_daily_user table.

    It will return entries only if you populate UsageDailyUser
    somewhere in your pipeline (cron / post-session job).
    """
    q = db.query(UsageDailyUser).filter(
        UsageDailyUser.user_id == current_user.id,
    )

    if date_from:
        q = q.filter(UsageDailyUser.date >= date_from)
    if date_to:
        q = q.filter(UsageDailyUser.date <= date_to)

    rows = (
        q.order_by(UsageDailyUser.date.desc())
        .limit(limit)
        .all()
    )
    return rows
