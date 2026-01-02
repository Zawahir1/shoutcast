# voices_routes.py
from __future__ import annotations

import os
from datetime import datetime
from io import BytesIO
from typing import List, Optional

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
    status,
)
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from database import get_db
from auth_utils import get_current_user
from models import Voice, User

from elevenlabs.client import ElevenLabs
from dotenv import load_dotenv

router = APIRouter(prefix="/voices", tags=["voices"])

# -------------------------------------------------------------------
# ElevenLabs client (for cloning)
# -------------------------------------------------------------------

load_dotenv()  # Load environment variables
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")
eleven_client: Optional[ElevenLabs] = (
    ElevenLabs(api_key=ELEVENLABS_API_KEY) if ELEVENLABS_API_KEY else None
)


def require_eleven_client() -> ElevenLabs:
    """
    Ensure we have a configured ElevenLabs client.
    Return HTTP 500 if not configured, instead of crashing.
    """
    if eleven_client is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ELEVENLABS_API_KEY not configured on server",
        )
    return eleven_client


# -------------------------------------------------------------------
# Schemas
# -------------------------------------------------------------------

class VoiceRead(BaseModel):
    id: str
    provider: str
    provider_voice_id: str
    name: str
    description: Optional[str] = None
    kind: str
    language_code: Optional[str] = None
    is_active: bool

    class Config:
        orm_mode = True


# -------------------------------------------------------------------
# GET /voices  – public system_default voices
# -------------------------------------------------------------------

@router.get("/", response_model=List[VoiceRead])
def list_public_voices(
    db: Session = Depends(get_db),
) -> List[Voice]:
    """
    List active system_default voices.
    These are the shared voices any user can select.
    """
    voices = (
        db.query(Voice)
        .filter(
            Voice.kind == "system_default",
            Voice.is_active.is_(True),
            Voice.deleted_at.is_(None),
        )
        .order_by(Voice.name.asc())
        .all()
    )
    return voices


# -------------------------------------------------------------------
# GET /voices/me – my voices (defaults + my cloned)
# -------------------------------------------------------------------

@router.get("/me", response_model=List[VoiceRead])
def list_my_voices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Voice]:
    """
    Return:
      - all active system_default voices
      - all active user_cloned voices owned by the current user
    """
    voices = (
        db.query(Voice)
        .filter(
            Voice.is_active.is_(True),
            Voice.deleted_at.is_(None),
            or_(
                Voice.kind == "system_default",
                Voice.owner_user_id == current_user.id,
            ),
        )
        .order_by(Voice.kind.asc(), Voice.name.asc())
        .all()
    )
    return voices


# -------------------------------------------------------------------
# POST /voices/clone – create user_cloned voice
# -------------------------------------------------------------------

@router.post("/clone", response_model=VoiceRead, status_code=status.HTTP_201_CREATED)
async def clone_voice(
    name: str = Form(..., min_length=1, max_length=255),
    description: Optional[str] = Form(None, max_length=2000),
    language_code: Optional[str] = Form(None, max_length=16),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Clone a voice for the current user using ElevenLabs IVC.

    Body: multipart/form-data
      - name: str
      - description: optional str
      - language_code: optional str
      - file: audio file (wav/mp3/etc)
    """
    # -------------------------------------------
    # Enforce Plan Limits
    # -------------------------------------------
    allowed_plans = ["Silver", "Gold", "Platinum"]
    
    # 1. Check if plan allows cloning
    if not current_user.current_plan or current_user.current_plan not in allowed_plans:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your current plan does not support voice cloning. Please upgrade to Silver, Gold, or Platinum."
        )

    # 2. Check Clone Limit (Max 1 for these plans)
    # Count existing user_cloned voices
    existing_clones_count = (
        db.query(Voice)
        .filter(
            Voice.owner_user_id == current_user.id,
            Voice.kind == "user_cloned",
            Voice.is_active.is_(True),
            Voice.deleted_at.is_(None)
        )
        .count()
    )

    if existing_clones_count >= 1:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only clone 1 voice on your current plan."
        )

    # Basic content-type guard
    if file.content_type and not file.content_type.startswith("audio/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported content type: {file.content_type}",
        )

    # Limit file size (e.g. 20 MB max)
    raw = await file.read()
    max_bytes = 20 * 1024 * 1024
    if len(raw) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Empty audio file",
        )
    if len(raw) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audio file too large (max 20 MB)",
        )

    client = require_eleven_client()

    # Call ElevenLabs IVC API
    try:
        ivc_voice = client.voices.ivc.create(
            name=name,
            files=[BytesIO(raw)],
        )
    except Exception as e:
        # Wrap provider error for frontend
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Voice cloning failed: {e}",
        )

    # ivc_voice.voice_id is provider's ID (per ElevenLabs docs)
    from uuid import uuid4

    local_id = str(uuid4())
    db_voice = Voice(
        id=local_id,
        provider="elevenlabs",
        provider_voice_id=getattr(ivc_voice, "voice_id", None),
        name=name,
        description=description,
        kind="user_cloned",
        owner_user_id=current_user.id,
        language_code=language_code,
        is_active=True,
    )

    db.add(db_voice)
    db.commit()
    db.refresh(db_voice)

    return db_voice


# -------------------------------------------------------------------
# DELETE /voices/{voice_id} – delete my cloned voice
# -------------------------------------------------------------------

@router.delete("/{voice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_voice(
    voice_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Soft-delete a cloned voice owned by the current user.

    Rules:
      - Only kind == "user_cloned" can be deleted here.
      - Only if owner_user_id == current_user.id.
      - We do NOT delete system_default voices.
    """
    voice: Voice | None = db.query(Voice).filter(Voice.id == voice_id).first()

    if voice is None or voice.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Voice not found",
        )

    if voice.kind != "user_cloned":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only user-cloned voices can be deleted",
        )

    if voice.owner_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not own this voice",
        )

    # Soft delete – keep row for audit but hide from normal queries
    voice.is_active = False
    voice.deleted_at = datetime.utcnow()

    db.add(voice)
    db.commit()

    # (Optional later: call ElevenLabs API to delete remote voice as well)
    # try:
    #     client = require_eleven_client()
    #     client.voices.delete(voice_id=voice.provider_voice_id)
    # except Exception:
    #     # Log but don't fail the API; local deletion already done
    #     pass

    return None
