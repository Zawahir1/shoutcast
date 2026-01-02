# sessions_routes.py
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func

from database import get_db
from auth_utils import get_current_user
from models import (
    User,
    TranslationSession,
    TranscriptSegment,
    AudioFile,
)

router = APIRouter(prefix="", tags=["sessions"])


# ---------------------------------------------------------
# Schemas
# ---------------------------------------------------------

class SessionSummary(BaseModel):
    id: str
    mode: str
    status: str
    source_language: str
    target_language: str
    started_at: datetime
    ended_at: Optional[datetime]
    total_input_seconds: Optional[int]
    total_output_seconds: Optional[int]
    total_segments: Optional[int]

    class Config:
        orm_mode = True


class SessionDetail(SessionSummary):
    source_voice_id: Optional[str]
    target_voice_id: Optional[str]


class TranscriptSegmentRead(BaseModel):
    id: int
    index_in_session: int
    start_ms: Optional[int]
    end_ms: Optional[int]
    original_text: str
    original_lang: str
    translated_text: Optional[str]
    translated_lang: Optional[str]
    created_at: datetime

    class Config:
        orm_mode = True


class AudioFileRead(BaseModel):
    id: str
    role: str
    storage_provider: str
    bucket: str
    object_key: str
    duration_seconds: Optional[int]
    mime_type: Optional[str]
    sample_rate: Optional[int]
    language: Optional[str]
    created_at: datetime

    class Config:
        orm_mode = True


# ---------------------------------------------------------
# Helpers
# ---------------------------------------------------------

def _get_session_for_user(
    db: Session,
    session_id: str,
    user: User,
) -> TranslationSession:
    session = (
        db.query(TranslationSession)
        .filter(
            TranslationSession.id == session_id,
            TranslationSession.user_id == user.id,
            TranslationSession.deleted_at.is_(None),
        )
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


# ---------------------------------------------------------
# GET /sessions – list my sessions
# ---------------------------------------------------------

@router.get("/sessions", response_model=List[SessionSummary])
def list_my_sessions(
    status_: Optional[str] = Query(None, alias="status"),
    mode: Optional[str] = Query(None),
    started_from: Optional[datetime] = Query(None),
    started_to: Optional[datetime] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[TranslationSession]:
    q = db.query(TranslationSession).filter(
        TranslationSession.user_id == current_user.id,
        TranslationSession.deleted_at.is_(None),
    )

    if status_:
        q = q.filter(TranslationSession.status == status_)
    if mode:
        q = q.filter(TranslationSession.mode == mode)
    if started_from:
        q = q.filter(TranslationSession.started_at >= started_from)
    if started_to:
        q = q.filter(TranslationSession.started_at <= started_to)

    sessions = (
        q.order_by(TranslationSession.started_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return sessions


# ---------------------------------------------------------
# GET /sessions/{id} – session detail
# ---------------------------------------------------------

@router.get("/sessions/{session_id}", response_model=SessionDetail)
def get_session_detail(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TranslationSession:
    session = _get_session_for_user(db, session_id, current_user)
    return session


# ---------------------------------------------------------
# GET /sessions/{id}/segments – all transcript segments
# ---------------------------------------------------------

@router.get(
    "/sessions/{session_id}/segments",
    response_model=List[TranscriptSegmentRead],
)
def get_session_segments(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[TranscriptSegment]:
    _ = _get_session_for_user(db, session_id, current_user)

    segments = (
        db.query(TranscriptSegment)
        .filter(
            TranscriptSegment.session_id == session_id,
            TranscriptSegment.user_id == current_user.id,
            TranscriptSegment.deleted_at.is_(None),
        )
        .order_by(TranscriptSegment.index_in_session.asc())
        .all()
    )
    return segments


# ---------------------------------------------------------
# GET /sessions/{id}/audio – metadata for audio files
# ---------------------------------------------------------

@router.get(
    "/sessions/{session_id}/audio",
    response_model=List[AudioFileRead],
)
def get_session_audio_files(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[AudioFile]:
    _ = _get_session_for_user(db, session_id, current_user)

    files = (
        db.query(AudioFile)
        .filter(
            AudioFile.session_id == session_id,
            AudioFile.user_id == current_user.id,
            AudioFile.deleted_at.is_(None),
        )
        .order_by(AudioFile.created_at.asc())
        .all()
    )
    return files


# ---------------------------------------------------------
# DELETE /sessions/{id} – soft delete session + children
# ---------------------------------------------------------

@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = _get_session_for_user(db, session_id, current_user)
    now = datetime.utcnow()

    # Soft delete the session
    session.deleted_at = now
    db.add(session)

    # Soft delete segments
    (
        db.query(TranscriptSegment)
        .filter(
            TranscriptSegment.session_id == session_id,
            TranscriptSegment.user_id == current_user.id,
            TranscriptSegment.deleted_at.is_(None),
        )
        .update({"deleted_at": now}, synchronize_session=False)
    )

    # Soft delete audio files
    (
        db.query(AudioFile)
        .filter(
            AudioFile.session_id == session_id,
            AudioFile.user_id == current_user.id,
            AudioFile.deleted_at.is_(None),
        )
        .update({"deleted_at": now}, synchronize_session=False)
    )

    db.commit()
    return None
