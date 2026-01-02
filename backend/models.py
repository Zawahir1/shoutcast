# models.py
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Column,
    String,
    Text,
    Integer,
    DateTime,
    Boolean,
    ForeignKey,
    BigInteger,
    UniqueConstraint,
    JSON,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship, Mapped, mapped_column

from database import Base  # 👈 flat import (no .database package-style)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )


class SoftDeleteMixin:
    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


# ---------------------------------------------------------
# Users / auth
# ---------------------------------------------------------

class User(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    full_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # 'user' | 'admin' | 'superadmin'
    role: Mapped[str] = mapped_column(String(32), default="user", nullable=False)

    # 'active' | 'suspended' | 'banned' | 'deleted'
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)

    current_plan: Mapped[Optional[str]] = mapped_column(String(64), nullable=True) # e.g. 'Bronze', 'Gold'
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, default=False, nullable=True)

    subscriptions = relationship("UserSubscription", back_populates="user")
    minute_grants = relationship("MinuteGrant", back_populates="user")
    minute_usage = relationship("MinuteUsage", back_populates="user")
    voices = relationship("Voice", back_populates="owner_user")
    sessions = relationship("TranslationSession", back_populates="user")


class UserSuspension(Base):
    __tablename__ = "user_suspensions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    reason: Mapped[Optional[str]] = mapped_column(Text)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    created_by: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )

    user = relationship("User", foreign_keys=[user_id], backref="suspensions")
    admin = relationship("User", foreign_keys=[created_by])


# ---------------------------------------------------------
# Plans / minutes / billing
# ---------------------------------------------------------

class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)

    # 'subscription' | 'topup'
    type: Mapped[str] = mapped_column(String(32), nullable=False)

    minutes_total: Mapped[int] = mapped_column(Integer, nullable=False)
    interval: Mapped[Optional[str]] = mapped_column(String(32))  # 'monthly', 'yearly', null
    price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )

    subscriptions = relationship("UserSubscription", back_populates="plan")


class UserSubscription(Base):
    __tablename__ = "user_subscriptions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    plan_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("plans.id", ondelete="RESTRICT"), nullable=False
    )

    external_ref: Mapped[Optional[str]] = mapped_column(String(255))

    # 'active' | 'past_due' | 'canceled' | 'expired'
    status: Mapped[str] = mapped_column(String(32), nullable=False)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )

    user = relationship("User", back_populates="subscriptions")
    plan = relationship("Plan", back_populates="subscriptions")


class MinuteGrant(Base):
    __tablename__ = "minute_grants"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    source: Mapped[str] = mapped_column(String(32), nullable=False)  # 'plan' | 'topup' | ...
    plan_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("plans.id", ondelete="SET NULL")
    )
    minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    seconds_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    user = relationship("User", back_populates="minute_grants")
    plan = relationship("Plan")


class MinuteUsage(Base):
    __tablename__ = "minute_usage"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("translation_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )
    seconds_used: Mapped[int] = mapped_column(Integer, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )

    user = relationship("User", back_populates="minute_usage")
    session = relationship("TranslationSession", back_populates="minute_usage_entries")


# ---------------------------------------------------------
# Voices
# ---------------------------------------------------------

class Voice(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "voices"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True
    )
    provider: Mapped[str] = mapped_column(String(64), nullable=False)        # 'elevenlabs'
    provider_voice_id: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)

    # 'system_default' | 'user_cloned'
    kind: Mapped[str] = mapped_column(String(32), nullable=False)

    owner_user_id: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL")
    )
    language_code: Mapped[Optional[str]] = mapped_column(String(16))

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    owner_user = relationship("User", back_populates="voices")


# ---------------------------------------------------------
# Sessions / recordings / transcripts
# ---------------------------------------------------------

class TranslationSession(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "translation_sessions"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    source_language: Mapped[str] = mapped_column(String(16), nullable=False)  # 'en'
    target_language: Mapped[str] = mapped_column(String(16), nullable=False)  # 'ur'

    source_voice_id: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False), ForeignKey("voices.id", ondelete="SET NULL")
    )
    target_voice_id: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False), ForeignKey("voices.id", ondelete="SET NULL")
    )

    # Store full output configuration (list of target langs, voices, labels)
    output_config: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True)

    # 'live' | 'upload'
    mode: Mapped[str] = mapped_column(String(16), nullable=False)

    # 'running' | 'completed' | 'failed' | 'canceled'
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="running")

    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    total_input_seconds: Mapped[Optional[int]] = mapped_column(Integer)
    total_output_seconds: Mapped[Optional[int]] = mapped_column(Integer)
    total_segments: Mapped[Optional[int]] = mapped_column(Integer)

    user = relationship("User", back_populates="sessions")
    source_voice = relationship("Voice", foreign_keys=[source_voice_id])
    target_voice = relationship("Voice", foreign_keys=[target_voice_id])

    audio_files = relationship("AudioFile", back_populates="session")
    segments = relationship("TranscriptSegment", back_populates="session")
    minute_usage_entries = relationship("MinuteUsage", back_populates="session")


class AudioFile(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "audio_files"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False), ForeignKey("translation_sessions.id", ondelete="SET NULL")
    )
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    # 'input_original' | 'output_translated'
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    
    # Language code (e.g. 'en', 'es') - nullable for backward compatibility or generic files
    language: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)

    storage_provider: Mapped[str] = mapped_column(String(32), nullable=False)  # 's3' | 'gcs'
    bucket: Mapped[str] = mapped_column(String(255), nullable=False)
    object_key: Mapped[str] = mapped_column(String(1024), nullable=False)

    duration_seconds: Mapped[Optional[int]] = mapped_column(Integer)
    mime_type: Mapped[Optional[str]] = mapped_column(String(64))
    sample_rate: Mapped[Optional[int]] = mapped_column(Integer)

    session = relationship("TranslationSession", back_populates="audio_files")
    user = relationship("User")


class TranscriptSegment(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "transcript_segments"
    __table_args__ = (
        UniqueConstraint("session_id", "index_in_session", "translated_lang", name="uq_segment_index_lang"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("translation_sessions.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    index_in_session: Mapped[int] = mapped_column(Integer, nullable=False)  # 0,1,2,...

    start_ms: Mapped[Optional[int]] = mapped_column(Integer)
    end_ms: Mapped[Optional[int]] = mapped_column(Integer)

    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    original_lang: Mapped[str] = mapped_column(String(16), nullable=False)

    translated_text: Mapped[Optional[str]] = mapped_column(Text)
    translated_lang: Mapped[Optional[str]] = mapped_column(String(16))

    session = relationship("TranslationSession", back_populates="segments")
    user = relationship("User")


# ---------------------------------------------------------
# Analytics / KPIs
# ---------------------------------------------------------

class UsageDailyUser(Base):
    __tablename__ = "usage_daily_user"
    __table_args__ = (
        UniqueConstraint("user_id", "date", name="uq_usage_daily_user_date"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    date: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False)

    sessions_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_input_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_output_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )

    user = relationship("User")


class UsageDailyGlobal(Base):
    __tablename__ = "usage_daily_global"
    __table_args__ = (
        UniqueConstraint("date", name="uq_usage_daily_global_date"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    date: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False)

    total_sessions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_users_active: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_input_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_output_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )


# ---------------------------------------------------------
# Admin actions
# ---------------------------------------------------------

class AdminAction(Base):
    __tablename__ = "admin_actions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    admin_user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    target_user_id: Mapped[Optional[str]] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL")
    )

    action_type: Mapped[str] = mapped_column(String(64), nullable=False)  # 'ban_user', etc.
    details: Mapped[Optional[dict]] = mapped_column(JSONB)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, nullable=False
    )

    admin = relationship("User", foreign_keys=[admin_user_id])
    target_user = relationship("User", foreign_keys=[target_user_id])
