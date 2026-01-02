# platform_routes.py
from __future__ import annotations

from datetime import datetime
from typing import List, Dict, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models import Voice

router = APIRouter(prefix="", tags=["platform"])


# ---------------------------------------------------------
# Static language config (keep in sync with your STT/translate)
# ---------------------------------------------------------

SUPPORTED_LANGUAGES = [
    {"code": "en", "name": "English", "direction": "ltr"},
    {"code": "es", "name": "Spanish", "direction": "ltr"},
    {"code": "fr", "name": "French", "direction": "ltr"},
    {"code": "pt", "name": "Portuguese", "direction": "ltr"},
    {"code": "ur", "name": "Urdu", "direction": "rtl"},
]


class FeatureFlags(BaseModel):
    file_upload_enabled: bool = True
    voice_cloning_enabled: bool = True
    history_enabled: bool = True
    admin_dashboard_enabled: bool = True


class ConfigResponse(BaseModel):
    supported_languages: List[dict]
    default_source_language: str
    default_target_language: str
    max_live_session_seconds: int
    max_upload_seconds: int
    features: FeatureFlags


class LanguageMeta(BaseModel):
    code: str
    name: str
    direction: str


class VoiceLangEntry(BaseModel):
    id: str
    name: str
    kind: str
    language_code: Optional[str]
    is_active: bool


class VoiceLanguageMap(BaseModel):
    languages: Dict[str, List[VoiceLangEntry]]


class DeepHealthResponse(BaseModel):
    status: str
    db_ok: bool
    timestamp: datetime


# ---------------------------------------------------------
# GET /config – platform config & feature flags
# ---------------------------------------------------------

@router.get("/config", response_model=ConfigResponse)
def get_config() -> ConfigResponse:
    return ConfigResponse(
        supported_languages=SUPPORTED_LANGUAGES,
        default_source_language="en",
        default_target_language="ur",
        max_live_session_seconds=60 * 60,   # 1 hour
        max_upload_seconds=60 * 60,        # 1 hour
        features=FeatureFlags(),
    )


# ---------------------------------------------------------
# GET /languages – what the UI should show
# ---------------------------------------------------------

@router.get("/languages", response_model=List[LanguageMeta])
def list_languages() -> List[LanguageMeta]:
    return [LanguageMeta(**lang) for lang in SUPPORTED_LANGUAGES]


# ---------------------------------------------------------
# GET /voices/languages – map languages -> voices
# ---------------------------------------------------------

@router.get("/voices/languages", response_model=VoiceLanguageMap)
def get_voice_language_map(
    db: Session = Depends(get_db),
) -> VoiceLanguageMap:
    voices = (
        db.query(Voice)
        .filter(
            Voice.is_active.is_(True),
            Voice.deleted_at.is_(None),
        )
        .all()
    )

    mapping: Dict[str, List[VoiceLangEntry]] = {}
    for v in voices:
        code = v.language_code or "unknown"
        if code not in mapping:
            mapping[code] = []
        mapping[code].append(
            VoiceLangEntry(
                id=v.id,
                name=v.name,
                kind=v.kind,
                language_code=v.language_code,
                is_active=v.is_active,
            )
        )

    return VoiceLanguageMap(languages=mapping)


# ---------------------------------------------------------
# GET /health/deep – DB-level health check
# ---------------------------------------------------------

@router.get("/health/deep", response_model=DeepHealthResponse)
def health_deep(db: Session = Depends(get_db)) -> DeepHealthResponse:
    db_ok = True
    try:
        # Simple DB ping
        db.execute("SELECT 1")
    except Exception:
        db_ok = False

    status_str = "ok" if db_ok else "degraded"

    return DeepHealthResponse(
        status=status_str,
        db_ok=db_ok,
        timestamp=datetime.utcnow(),
    )
