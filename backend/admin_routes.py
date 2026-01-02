# admin_routes.py
from __future__ import annotations

from datetime import datetime
from typing import List, Optional, Literal, Dict, Any

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, aliased

from database import get_db
from auth_utils import get_current_user
from models import (
    User,
    UserSuspension,
    Plan,
    Voice,
    TranslationSession,
    UsageDailyGlobal,
    UsageDailyUser,
    AdminAction,
    UserSubscription,
    MinuteGrant,
)

router = APIRouter(prefix="/admin", tags=["admin"])


# -------------------------------------------------------------------
# Admin guard
# -------------------------------------------------------------------

def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Only allow users with role 'admin' or 'superadmin'."""
    if current_user.role not in ("admin", "superadmin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user


# -------------------------------------------------------------------
# Schemas – Users
# -------------------------------------------------------------------

class AdminUserRead(BaseModel):
    id: str
    email: EmailStr
    full_name: Optional[str]
    role: str
    status: str
    current_plan: Optional[str]
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime]

    class Config:
        orm_mode = True


class UserStatusUpdate(BaseModel):
    status: Literal["active", "suspended", "banned", "pending_delete"]


class UserSuspensionCreate(BaseModel):
    reason: Optional[str] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None


class UserSuspensionRead(BaseModel):
    id: int
    reason: Optional[str]
    starts_at: datetime
    ends_at: Optional[datetime]
    created_at: datetime

    class Config:
        orm_mode = True


class AdminSubscriptionCreate(BaseModel):
    plan_id: int
    status: str = "active"  # 'active' | 'past_due' | 'canceled' | 'expired'
    external_ref: Optional[str] = None
    ends_at: Optional[datetime] = None


class AdminSubscriptionOut(BaseModel):
    id: int
    user_id: str
    plan_id: int
    status: str
    started_at: datetime
    ends_at: Optional[datetime] = None
    external_ref: Optional[str] = None

    class Config:
        from_attributes = True


class AdminSubscriptionStatusUpdate(BaseModel):
    status: str


class AdminMinuteGrantCreate(BaseModel):
    minutes: int
    source: str = "topup"  # e.g. 'topup', 'manual', 'promo'
    plan_id: Optional[int] = None
    expires_at: Optional[datetime] = None


class TierAssignmentRequest(BaseModel):
    tier: Literal["Bronze", "Silver", "Gold", "Platinum", "Pay As You Go"]
    use_default_hours: bool = True
    custom_hours: Optional[int] = None
    grant_source: str = "admin_tier_assignment"

# -------------------------------------------------------------------
# Schemas – Plans
# -------------------------------------------------------------------

class PlanRead(BaseModel):
    id: int
    code: str
    name: str
    description: Optional[str]
    type: str
    minutes_total: int
    interval: Optional[str]
    price_cents: int
    currency: str
    is_active: bool

    class Config:
        orm_mode = True


class PlanCreate(BaseModel):
    code: str
    name: str
    description: Optional[str] = None
    type: str                      # 'subscription' | 'topup'
    minutes_total: int
    interval: Optional[str] = None # 'monthly', 'yearly', etc.
    price_cents: int
    currency: str = "USD"
    is_active: bool = True


class PlanUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    minutes_total: Optional[int] = None
    interval: Optional[str] = None
    price_cents: Optional[int] = None
    currency: Optional[str] = None
    is_active: Optional[bool] = None


# -------------------------------------------------------------------
# Schemas – Voices (admin)
# -------------------------------------------------------------------

class VoiceAdminRead(BaseModel):
    id: str
    provider: str
    provider_voice_id: str
    name: str
    description: Optional[str]
    kind: str
    owner_user_id: Optional[str]
    language_code: Optional[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime]

    class Config:
        orm_mode = True


class VoiceAdminCreate(BaseModel):
    provider: str = "elevenlabs"
    provider_voice_id: str
    name: str
    description: Optional[str] = None
    kind: str = "system_default"      # usually 'system_default' here
    language_code: Optional[str] = None
    is_active: bool = True


class VoiceAdminUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    language_code: Optional[str] = None
    is_active: Optional[bool] = None


# -------------------------------------------------------------------
# Schemas – Sessions / Usage
# -------------------------------------------------------------------

class SessionRead(BaseModel):
    id: str
    user_id: str
    user_email: Optional[str]
    mode: str
    status: str
    source_language: str
    target_language: str
    started_at: datetime
    ended_at: Optional[datetime]
    total_input_seconds: Optional[int]
    total_output_seconds: Optional[int]


class UsageDailyGlobalRead(BaseModel):
    date: datetime
    total_sessions: int
    total_users_active: int
    total_input_seconds: int
    total_output_seconds: int

    class Config:
        orm_mode = True


class UsageDailyUserRead(BaseModel):
    user_id: str
    date: datetime
    sessions_count: int
    total_input_seconds: int
    total_output_seconds: int

    class Config:
        orm_mode = True


class UsageDailyResponse(BaseModel):
    global_stats: List[UsageDailyGlobalRead]
    users: List[UsageDailyUserRead]


class TopUserUsageRead(BaseModel):
    user_id: str
    email: Optional[str]
    total_sessions: int
    total_input_seconds: int
    total_output_seconds: int


# -------------------------------------------------------------------
# Schemas – Deletion requests (status-based)
# -------------------------------------------------------------------

class DeletionRequestRead(BaseModel):
    user_id: str
    email: EmailStr
    full_name: Optional[str]
    requested_at: datetime


# -------------------------------------------------------------------
# Schemas – Admin actions
# -------------------------------------------------------------------

class AdminActionRead(BaseModel):
    id: int
    admin_user_id: Optional[str]
    admin_email: Optional[str]
    target_user_id: Optional[str]
    target_email: Optional[str]
    action_type: str
    details: Optional[Dict[str, Any]]
    created_at: datetime


# ===================================================================
# 1) USER MANAGEMENT
# ===================================================================

@router.get("/users", response_model=List[AdminUserRead])
def list_users(
    status: Optional[str] = Query(None, description="Filter by user.status"),
    email: Optional[str] = Query(None, description="Search by email (contains)"),
    created_from: Optional[datetime] = Query(None),
    created_to: Optional[datetime] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[User]:
    q = db.query(User)

    if status:
        q = q.filter(User.status == status)
    if email:
        q = q.filter(User.email.ilike(f"%{email}%"))
    if created_from:
        q = q.filter(User.created_at >= created_from)
    if created_to:
        q = q.filter(User.created_at <= created_to)

    users = (
        q.order_by(User.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return users


@router.get("/users/{user_id}", response_model=AdminUserRead)
def get_user_detail(
    user_id: str,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.patch("/users/{user_id}/status", response_model=AdminUserRead)
def update_user_status(
    user_id: str,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    old_status = user.status
    user.status = payload.status

    db.add(user)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user.id,
            action_type="update_status",
            details={"old_status": old_status, "new_status": payload.status},
        )
    )
    db.commit()
    db.refresh(user)
    return user


@router.post(
    "/users/{user_id}/suspensions",
    response_model=UserSuspensionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_user_suspension(
    user_id: str,
    payload: UserSuspensionCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> UserSuspension:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    starts_at = payload.starts_at or datetime.utcnow()
    ends_at = payload.ends_at
    if ends_at is not None and ends_at <= starts_at:
        raise HTTPException(
            status_code=400,
            detail="ends_at must be greater than starts_at",
        )

    suspension = UserSuspension(
        user_id=user.id,
        reason=payload.reason,
        starts_at=starts_at,
        ends_at=ends_at,
        created_by=admin.id,
    )

    # Mark user as suspended (you can refine this logic later)
    user.status = "suspended"

    db.add(suspension)
    db.add(user)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user.id,
            action_type="create_suspension",
            details={
                "suspension_id": suspension.id,
                "reason": payload.reason,
                "starts_at": starts_at.isoformat(),
                "ends_at": ends_at.isoformat() if ends_at else None,
            },
        )
    )

    db.commit()
    db.refresh(suspension)
    return suspension


@router.delete(
    "/users/{user_id}/suspensions/{suspension_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_user_suspension(
    user_id: str,
    suspension_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    suspension = (
        db.query(UserSuspension)
        .filter(
            UserSuspension.id == suspension_id,
            UserSuspension.user_id == user_id,
        )
        .first()
    )
    if not suspension:
        raise HTTPException(status_code=404, detail="Suspension not found")

    user = db.query(User).filter(User.id == user_id).first()

    db.delete(suspension)

    # If no other active suspension remains, optionally set back to active
    if user and user.status == "suspended":
        now = datetime.utcnow()
        has_active = (
            db.query(UserSuspension)
            .filter(
                UserSuspension.user_id == user_id,
                UserSuspension.starts_at <= now,
                or_(
                    UserSuspension.ends_at.is_(None),
                    UserSuspension.ends_at >= now,
                ),
            )
            .count()
            > 0
        )
        if not has_active:
            user.status = "active"
            db.add(user)

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user_id,
            action_type="delete_suspension",
            details={"suspension_id": suspension_id},
        )
    )

    db.commit()
    return None



# Tier configuration mapping: tier name -> minutes per month
TIER_MINUTES_MAP = {
    "Bronze": 1500,     # 25 hours * 60
    "Silver": 6000,     # 100 hours * 60
    "Gold": 15000,      # 250 hours * 60
    "Platinum": 0,      # Custom
    "Pay As You Go": 0  # No default grant
}


@router.post("/users/{user_id}/assign-tier", status_code=status.HTTP_200_OK)
def assign_tier_to_user(
    user_id: str,
    payload: TierAssignmentRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    # Fetch user
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Validate custom hours if provided
    if not payload.use_default_hours:
        if payload.custom_hours is None or payload.custom_hours <= 0:
            raise HTTPException(
                status_code=400,
                detail="custom_hours must be a positive number when use_default_hours is False"
            )
    
    # Calculate minutes to grant
    if payload.use_default_hours:
        minutes_to_grant = TIER_MINUTES_MAP.get(payload.tier, 0)
    else:
        minutes_to_grant = payload.custom_hours * 60
    
    # Update user's current_plan
    old_plan = user.current_plan
    user.current_plan = payload.tier
    db.add(user)
    db.flush()
    
    # Grant minutes if applicable
    minute_grant = None
    if minutes_to_grant > 0:
        minute_grant = MinuteGrant(
            user_id=user.id,
            minutes=minutes_to_grant,
            source=payload.grant_source,
        )
        db.add(minute_grant)
        db.flush()
    
    # Log admin action
    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user.id,
            action_type="assign_tier",
            details={
                "old_tier": old_plan,
                "new_tier": payload.tier,
                "use_default_hours": payload.use_default_hours,
                "custom_hours": payload.custom_hours,
                "minutes_granted": minutes_to_grant,
                "minute_grant_id": minute_grant.id if minute_grant else None,
            },
        )
    )
    
    db.commit()
    
    return {
        "success": True,
        "message": f"Successfully assigned {payload.tier} tier to {user.email}",
        "tier": payload.tier,
        "minutes_granted": minutes_to_grant,
        "hours_granted": minutes_to_grant / 60,
        "voice_cloning_enabled": payload.tier in ["Silver", "Gold", "Platinum"],
    }


# ===================================================================
# 2) PLANS / PRICING
# ===================================================================

@router.get("/plans", response_model=List[PlanRead])
def list_plans(
    is_active: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[Plan]:
    q = db.query(Plan)
    if is_active is not None:
        q = q.filter(Plan.is_active == is_active)
    plans = q.order_by(Plan.created_at.desc()).all()
    return plans


@router.post("/plans", response_model=PlanRead, status_code=status.HTTP_201_CREATED)
def create_plan(
    payload: PlanCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> Plan:
    plan = Plan(
        code=payload.code,
        name=payload.name,
        description=payload.description,
        type=payload.type,
        minutes_total=payload.minutes_total,
        interval=payload.interval,
        price_cents=payload.price_cents,
        currency=payload.currency,
        is_active=payload.is_active,
    )

    db.add(plan)
    # Ensure plan.id exists before logging action
    try:
        db.flush()
    except Exception as e:
        db.rollback()
        # Most likely uniqueness error on code
        raise HTTPException(
            status_code=400,
            detail=f"Could not create plan: {e}",
        )

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            action_type="create_plan",
            details={"plan_id": plan.id, "code": plan.code},
        )
    )

    db.commit()
    db.refresh(plan)
    return plan


@router.put("/plans/{plan_id}", response_model=PlanRead)
def update_plan(
    plan_id: int,
    payload: PlanUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> Plan:
    plan = db.query(Plan).filter(Plan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")

    changes = payload.dict(exclude_unset=True)
    for field, value in changes.items():
        setattr(plan, field, value)

    db.add(plan)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            action_type="update_plan",
            details={"plan_id": plan.id, "changes": changes},
        )
    )

    db.commit()
    db.refresh(plan)
    return plan

@router.post(
    "/users/{user_id}/subscriptions",
    response_model=AdminSubscriptionOut,
    dependencies=[Depends(require_admin)],
)
def admin_create_subscription(
    user_id: str,
    payload: AdminSubscriptionCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    plan = (
        db.query(Plan)
        .filter(Plan.id == payload.plan_id, Plan.is_active.is_(True))
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found or inactive")
    if plan.type != "subscription":
        raise HTTPException(status_code=400, detail="Plan is not a subscription plan")

    now = datetime.utcnow()
    ends_at = payload.ends_at

    # Rough interval-based end date if not provided
    if ends_at is None and plan.interval:
        if plan.interval == "monthly":
            ends_at = now + timedelta(days=30)
        elif plan.interval == "yearly":
            ends_at = now + timedelta(days=365)

    sub = UserSubscription(
        user_id=user.id,
        plan_id=plan.id,
        status=payload.status,
        external_ref=payload.external_ref,
        started_at=now,
        ends_at=ends_at,
    )
    db.add(sub)
    db.flush()  # get sub.id

    # If subscription is active, grant minutes from plan
    if payload.status == "active":
        grant = MinuteGrant(
            user_id=user.id,
            source="plan",
            plan_id=plan.id,
            minutes=plan.minutes_total,
            granted_at=now,
            expires_at=ends_at,
        )
        db.add(grant)

    # Audit log
    action = AdminAction(
        admin_user_id=admin_user.id,
        target_user_id=user.id,
        action_type="create_subscription",
        details={
            "subscription_id": str(sub.id),
            "plan_id": plan.id,
            "status": payload.status,
        },
    )
    db.add(action)

    db.commit()
    db.refresh(sub)
    return sub


@router.post(
    "/users/{user_id}/subscriptions",
    response_model=AdminSubscriptionOut,
    dependencies=[Depends(require_admin)],
)
def admin_create_subscription(
    user_id: str,
    payload: AdminSubscriptionCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    plan = (
        db.query(Plan)
        .filter(Plan.id == payload.plan_id, Plan.is_active.is_(True))
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found or inactive")
    if plan.type != "subscription":
        raise HTTPException(status_code=400, detail="Plan is not a subscription plan")

    now = datetime.utcnow()
    ends_at = payload.ends_at

    # Rough interval-based end date if not provided
    if ends_at is None and plan.interval:
        if plan.interval == "monthly":
            ends_at = now + timedelta(days=30)
        elif plan.interval == "yearly":
            ends_at = now + timedelta(days=365)

    sub = UserSubscription(
        user_id=user.id,
        plan_id=plan.id,
        status=payload.status,
        external_ref=payload.external_ref,
        started_at=now,
        ends_at=ends_at,
    )
    db.add(sub)
    db.flush()  # get sub.id

    # If subscription is active, grant minutes from plan
    if payload.status == "active":
        grant = MinuteGrant(
            user_id=user.id,
            source="plan",
            plan_id=plan.id,
            minutes=plan.minutes_total,
            granted_at=now,
            expires_at=ends_at,
        )
        db.add(grant)

    # Audit log
    action = AdminAction(
        admin_user_id=admin_user.id,
        target_user_id=user.id,
        action_type="create_subscription",
        details={
            "subscription_id": str(sub.id),
            "plan_id": plan.id,
            "status": payload.status,
        },
    )
    db.add(action)

    db.commit()
    db.refresh(sub)
    return sub


@router.patch(
    "/subscriptions/{subscription_id}/status",
    response_model=AdminSubscriptionOut,
    dependencies=[Depends(require_admin)],
)
def admin_update_subscription_status(
    subscription_id: int,
    payload: AdminSubscriptionStatusUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    sub = (
        db.query(UserSubscription)
        .filter(UserSubscription.id == subscription_id)
        .first()
    )
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    old_status = sub.status
    sub.status = payload.status

    action = AdminAction(
        admin_user_id=admin_user.id,
        target_user_id=sub.user_id,
        action_type="update_subscription_status",
        details={
            "subscription_id": str(sub.id),
            "old_status": old_status,
            "new_status": payload.status,
        },
    )
    db.add(action)
    db.commit()
    db.refresh(sub)
    return sub

@router.post(
    "/users/{user_id}/minute-grants",
    dependencies=[Depends(require_admin)],
)
def admin_create_minute_grant(
    user_id: str,
    payload: AdminMinuteGrantCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    if payload.minutes <= 0:
        raise HTTPException(status_code=400, detail="minutes must be positive")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    plan = None
    if payload.plan_id is not None:
        plan = db.query(Plan).filter(Plan.id == payload.plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="Plan not found")

    now = datetime.utcnow()
    grant = MinuteGrant(
        user_id=user.id,
        source=payload.source,
        plan_id=plan.id if plan else None,
        minutes=payload.minutes,
        granted_at=now,
        expires_at=payload.expires_at,
    )
    db.add(grant)

    action = AdminAction(
        admin_user_id=admin_user.id,
        target_user_id=user.id,
        action_type="grant_minutes",
        details={
            "minutes": payload.minutes,
            "source": payload.source,
            "plan_id": payload.plan_id,
        },
    )
    db.add(action)

    db.commit()
    return {"ok": True, "grant_id": grant.id}



@router.delete("/plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    plan = db.query(Plan).filter(Plan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")

    if not plan.is_active:
        # idempotent
        return None

    plan.is_active = False
    db.add(plan)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            action_type="deactivate_plan",
            details={"plan_id": plan.id},
        )
    )
    db.commit()
    return None


# ===================================================================
# 3) VOICES MANAGEMENT (ADMIN)
# ===================================================================

@router.get("/voices", response_model=List[VoiceAdminRead])
def admin_list_voices(
    kind: Optional[str] = Query(None, description="system_default | user_cloned"),
    is_active: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[Voice]:
    q = db.query(Voice)
    if kind:
        q = q.filter(Voice.kind == kind)
    if is_active is not None:
        q = q.filter(Voice.is_active == is_active)

    voices = q.order_by(Voice.created_at.desc()).all()
    return voices


@router.post("/voices", response_model=VoiceAdminRead, status_code=status.HTTP_201_CREATED)
def admin_create_voice(
    payload: VoiceAdminCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> Voice:
    from uuid import uuid4

    if payload.kind not in ("system_default", "user_cloned"):
        raise HTTPException(status_code=400, detail="Invalid voice kind")

    voice = Voice(
        id=str(uuid4()),
        provider=payload.provider,
        provider_voice_id=payload.provider_voice_id,
        name=payload.name,
        description=payload.description,
        kind=payload.kind,
        owner_user_id=None,  # system voices are global
        language_code=payload.language_code,
        is_active=payload.is_active,
    )
    db.add(voice)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            action_type="create_voice",
            details={"voice_id": voice.id, "kind": voice.kind},
        )
    )

    db.commit()
    db.refresh(voice)
    return voice


@router.patch("/voices/{voice_id}", response_model=VoiceAdminRead)
def admin_update_voice(
    voice_id: str,
    payload: VoiceAdminUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> Voice:
    voice = db.query(Voice).filter(Voice.id == voice_id).first()
    if not voice:
        raise HTTPException(status_code=404, detail="Voice not found")

    changes = payload.dict(exclude_unset=True)
    if not changes:
        return voice

    for field, value in changes.items():
        setattr(voice, field, value)

    db.add(voice)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            action_type="update_voice",
            details={"voice_id": voice.id, "changes": changes},
        )
    )

    db.commit()
    db.refresh(voice)
    return voice


@router.delete("/voices/{voice_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_voice(
    voice_id: str,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    voice = db.query(Voice).filter(Voice.id == voice_id).first()
    if not voice:
        raise HTTPException(status_code=404, detail="Voice not found")

    if voice.deleted_at is None:
        voice.deleted_at = datetime.utcnow()
    voice.is_active = False

    db.add(voice)
    db.flush()

    db.add(
        AdminAction(
            admin_user_id=admin.id,
            action_type="delete_voice",
            details={"voice_id": voice.id},
        )
    )

    db.commit()
    return None


# ===================================================================
# 4) SESSIONS & USAGE MONITORING
# ===================================================================

@router.get("/sessions", response_model=List[SessionRead])
def admin_list_sessions(
    user_id: Optional[str] = Query(None),
    user_email: Optional[str] = Query(None),
    status_: Optional[str] = Query(None, alias="status"),
    mode: Optional[str] = Query(None),
    started_from: Optional[datetime] = Query(None),
    started_to: Optional[datetime] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[SessionRead]:
    q = (
        db.query(TranslationSession, User.email)
        .join(User, TranslationSession.user_id == User.id)
    )

    if user_id:
        q = q.filter(TranslationSession.user_id == user_id)
    if user_email:
        q = q.filter(User.email.ilike(f"%{user_email}%"))
    if status_:
        q = q.filter(TranslationSession.status == status_)
    if mode:
        q = q.filter(TranslationSession.mode == mode)
    if started_from:
        q = q.filter(TranslationSession.started_at >= started_from)
    if started_to:
        q = q.filter(TranslationSession.started_at <= started_to)

    rows = (
        q.order_by(TranslationSession.started_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    sessions: List[SessionRead] = []
    for session, email in rows:
        sessions.append(
            SessionRead(
                id=session.id,
                user_id=session.user_id,
                user_email=email,
                mode=session.mode,
                status=session.status,
                source_language=session.source_language,
                target_language=session.target_language,
                started_at=session.started_at,
                ended_at=session.ended_at,
                total_input_seconds=session.total_input_seconds,
                total_output_seconds=session.total_output_seconds,
            )
        )
    return sessions


@router.get("/usage/daily", response_model=UsageDailyResponse)
def admin_usage_daily(
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> UsageDailyResponse:
    qg = db.query(UsageDailyGlobal)
    qu = db.query(UsageDailyUser)

    if date_from:
        qg = qg.filter(UsageDailyGlobal.date >= date_from)
        qu = qu.filter(UsageDailyUser.date >= date_from)
    if date_to:
        qg = qg.filter(UsageDailyGlobal.date <= date_to)
        qu = qu.filter(UsageDailyUser.date <= date_to)

    global_stats = qg.order_by(UsageDailyGlobal.date.desc()).all()
    users_stats = qu.order_by(UsageDailyUser.date.desc()).all()

    return UsageDailyResponse(
        global_stats=global_stats,
        users=users_stats,
    )


@router.get("/usage/users", response_model=List[TopUserUsageRead])
def admin_top_users(
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[TopUserUsageRead]:
    q = (
        db.query(
            UsageDailyUser.user_id.label("user_id"),
            func.sum(UsageDailyUser.sessions_count).label("sessions"),
            func.sum(UsageDailyUser.total_input_seconds).label("input_seconds"),
            func.sum(UsageDailyUser.total_output_seconds).label("output_seconds"),
        )
        .group_by(UsageDailyUser.user_id)
    )

    if date_from:
        q = q.filter(UsageDailyUser.date >= date_from)
    if date_to:
        q = q.filter(UsageDailyUser.date <= date_to)

    rows = (
        q.order_by(func.sum(UsageDailyUser.total_input_seconds).desc())
        .limit(limit)
        .all()
    )

    user_ids = [r.user_id for r in rows]
    emails_map: Dict[str, Optional[str]] = {}
    if user_ids:
        user_rows = db.query(User.id, User.email).filter(User.id.in_(user_ids)).all()
        emails_map = {u.id: u.email for u in user_rows}

    result: List[TopUserUsageRead] = []
    for r in rows:
        result.append(
            TopUserUsageRead(
                user_id=r.user_id,
                email=emails_map.get(r.user_id),
                total_sessions=r.sessions,
                total_input_seconds=r.input_seconds,
                total_output_seconds=r.output_seconds,
            )
        )
    return result


# ===================================================================
# 5) DELETION REQUESTS (status = 'pending_delete')
# ===================================================================

@router.get("/deletion-requests", response_model=List[DeletionRequestRead])
def admin_list_deletion_requests(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[DeletionRequestRead]:
    users = (
        db.query(User)
        .filter(User.status == "pending_delete")
        .order_by(User.updated_at.desc())
        .all()
    )
    return [
        DeletionRequestRead(
            user_id=u.id,
            email=u.email,
            full_name=u.full_name,
            requested_at=u.updated_at,
        )
        for u in users
    ]


@router.post(
    "/deletion-requests/{user_id}/approve",
    status_code=status.HTTP_204_NO_CONTENT,
)
def admin_approve_deletion(
    user_id: str,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = (
        db.query(User)
        .filter(User.id == user_id, User.status == "pending_delete")
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="Deletion request not found")

    # Soft-delete & anonymize
    original_email = user.email
    original_name = user.full_name

    anon_suffix = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    user.email = f"deleted+{user.id[:8]}+{anon_suffix}@example.invalid"
    user.full_name = None
    user.password_hash = None
    user.status = "deleted"
    user.deleted_at = datetime.utcnow()

    db.add(user)
    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user.id,
            action_type="approve_deletion",
            details={
                "original_email": original_email,
                "original_name": original_name,
            },
        )
    )
    db.commit()
    return None


@router.post(
    "/deletion-requests/{user_id}/reject",
    status_code=status.HTTP_204_NO_CONTENT,
)
def admin_reject_deletion(
    user_id: str,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = (
        db.query(User)
        .filter(User.id == user_id, User.status == "pending_delete")
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="Deletion request not found")

    user.status = "active"
    db.add(user)
    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user.id,
            action_type="reject_deletion",
            details={},
        )
    )
    db.commit()
    return None


# ===================================================================
# 6) ADMIN ACTIONS LOG
# ===================================================================

@router.get("/actions", response_model=List[AdminActionRead])
def admin_list_actions(
    action_type: Optional[str] = Query(None),
    admin_user_id: Optional[str] = Query(None),
    target_user_id: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> List[AdminActionRead]:
    admin_alias = aliased(User)
    target_alias = aliased(User)

    q = (
        db.query(
            AdminAction,
            admin_alias.email.label("admin_email"),
            target_alias.email.label("target_email"),
        )
        .outerjoin(admin_alias, AdminAction.admin_user_id == admin_alias.id)
        .outerjoin(target_alias, AdminAction.target_user_id == target_alias.id)
    )

    if action_type:
        q = q.filter(AdminAction.action_type == action_type)
    if admin_user_id:
        q = q.filter(AdminAction.admin_user_id == admin_user_id)
    if target_user_id:
        q = q.filter(AdminAction.target_user_id == target_user_id)

    rows = (
        q.order_by(AdminAction.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    result: List[AdminActionRead] = []
    for action, admin_email, target_email in rows:
        result.append(
            AdminActionRead(
                id=action.id,
                admin_user_id=action.admin_user_id,
                admin_email=admin_email,
                target_user_id=action.target_user_id,
                target_email=target_email,
                action_type=action.action_type,
                details=action.details,
                created_at=action.created_at,
            )
        )
    return result
