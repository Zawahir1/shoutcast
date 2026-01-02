import os
import json
import asyncio
import base64
from typing import Dict, List, Optional
import time
from io import BytesIO
import websockets
import wave
from datetime import datetime
from collections import Counter # 👈 NEW
import httpx # 👈 NEW

from fastapi import FastAPI, WebSocket, Depends, UploadFile, File, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import AsyncOpenAI
from elevenlabs.client import ElevenLabs
from google.cloud import translate_v2 as translate

from auth_routes import router as auth_router
from voice_routes import router as voice_router
from user_routes import router as user_router
from session_routes import router as session_router
from usage_routes import router as usage_router

from sqlalchemy.orm import Session 
from sqlalchemy import or_, func       
from database import get_db      
from models import Voice, User, TranslationSession, AudioFile, TranscriptSegment, MinuteGrant, MinuteUsage 
from auth_utils import get_current_user
from uuid import uuid4  

import re

# --------------------
# Env & Config
# --------------------

load_dotenv()

ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
BACKEND_BASE_URL =  "https://shoutcastvoice.ai/api/"

if not ELEVENLABS_API_KEY or not OPENAI_API_KEY:
    raise RuntimeError("Missing ELEVENLABS_API_KEY or OPENAI_API_KEY in .env")

openai_client = AsyncOpenAI(api_key=OPENAI_API_KEY)

eleven_client = ElevenLabs(
    api_key=ELEVENLABS_API_KEY,
    # Use global preview for lower TTS latency (US/EU/Asia)
    base_url="https://api-global-preview.elevenlabs.io",
)

translate_client = translate.Client()

ELEVEN_STT_MODEL_ID = "scribe_v2_realtime"   # Confirm exact id in your dashboard/docs
ELEVEN_STT_SAMPLE_RATE = 16000               # Match your browser audio if you can
ELEVEN_TTS_MODEL_ID = "eleven_flash_v2_5"    # Fast low-latency TTS (Flash v2.5)

app = FastAPI()

from admin_routes import router as admin_router
from payment_routes import router as payment_router

app.include_router(auth_router)
app.include_router(voice_router)
app.include_router(user_router)
app.include_router(session_router)
app.include_router(usage_router)
app.include_router(admin_router)
app.include_router(payment_router)

from fastapi.staticfiles import StaticFiles
os.makedirs("storage", exist_ok=True)
app.mount("/files", StaticFiles(directory="storage"), name="storage")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --------------------
# Data Models
# --------------------


class OutputConfig(BaseModel):
    target_lang: str
    voice_id: str
    label: Optional[str] = None

class LiveSessionCreate(BaseModel):
    source_lang: str = "en"
    outputs: List[OutputConfig]
    save_outputs: bool = True


class LiveSession:
    def __init__(
        self,
        session_id: str,
        cfg: LiveSessionCreate,
        user_id: str = None,
        db_session_id: str = None,
        remaining_seconds: int = 0,  # 👈 NEW
    ):
        self.session_id = session_id
        self.cfg = cfg
        self.host_ws: Optional[WebSocket] = None
        self.listeners: List[WebSocket] = []
        self.user_id = user_id
        self.db_session_id = db_session_id
        
        # Usage tracking
        self.remaining_seconds = remaining_seconds
        self.start_time = None # Will be set when WS connects
        self.last_usage_update = None

        # Audio recording buffers
        self.original_audio_buffer = BytesIO()
        # Map target_lang -> BytesIO
        self.translated_audio_buffers: Dict[str, BytesIO] = {}
        
        # Initialize buffers for all outputs
        if self.cfg.outputs:
            for out in self.cfg.outputs:
                self.translated_audio_buffers[out.target_lang] = BytesIO()

        self.segment_counter = 0
        self.should_end_session = False  # Flag to indicate explicit session end
        
        # Listener tracking
        self.listener_locations: Dict[WebSocket, str] = {} # WS -> "City, Country"
        
        # Multi-language listener routing
        self.outputs = cfg.outputs
        # listeners_by_lang: "es" -> [ws1, ws2], "fr" -> [ws3]
        self.listeners_by_lang: Dict[str, List[WebSocket]] = {
            out.target_lang: [] for out in self.outputs
        }
        # Also track "original" listeners (no translation, just transcript)
        self.listeners_original: List[WebSocket] = []

        if self.db_session_id:
            # If resuming, we might want to load the last segment counter
            pass

    async def broadcast_text(self, data: dict, target_lang: str = None):
        """
        Send JSON to host and listeners.
        If target_lang is provided, send only to listeners of that language.
        If target_lang is None, send to ALL listeners (e.g. original transcripts).
        """
        # Send to host (always)
        if self.host_ws:
            try:
                await self.host_ws.send_json(data)
            except Exception as e:
                print(f"[{self.session_id}] Error sending text to host: {e}")

        # Determine target listeners
        targets = []
        if target_lang:
            # Send to specific language group
            targets = self.listeners_by_lang.get(target_lang, [])
        else:
            # Send to ALL groups + original
            targets = self.listeners_original[:]
            for lang_list in self.listeners_by_lang.values():
                targets.extend(lang_list)

        # Send to targets
        to_remove = []
        for ws in targets:
            try:
                await ws.send_json(data)
            except Exception:
                to_remove.append(ws)

        # Cleanup disconnected
        for ws in to_remove:
            self.remove_listener(ws)

    async def broadcast_audio(self, chunk: bytes, target_lang: str):
        """Send audio bytes ONLY to listeners of a specific language."""
        targets = self.listeners_by_lang.get(target_lang, [])
        
        to_remove = []
        for ws in targets:
            try:
                await ws.send_bytes(chunk)
            except Exception as e:
                # print(f"[{self.session_id}] Error broadcasting audio to listener: {e}")
                to_remove.append(ws)

        for ws in to_remove:
            self.remove_listener(ws)

    def remove_listener(self, ws: WebSocket):
        """Helper to remove a listener from all lists."""
        if ws in self.listeners:
            self.listeners.remove(ws)
        if ws in self.listeners_original:
            self.listeners_original.remove(ws)
        for lang_list in self.listeners_by_lang.values():
            if ws in lang_list:
                lang_list.remove(ws)
        if ws in self.listener_locations:
            del self.listener_locations[ws]

    async def broadcast_stats(self):
        """Broadcast audience statistics to host."""
        if not self.host_ws:
            return
            
        # Aggregate locations
        locations = list(self.listener_locations.values())
        stats = dict(Counter(locations))
        
        # Calculate total listeners across all languages
        total = len(self.listeners_original) + sum(len(l) for l in self.listeners_by_lang.values())
        
        try:
            await self.host_ws.send_json({
                "type": "audience_stats",
                "stats": stats,
                "total_listeners": total
            })
        except Exception as e:
            print(f"[{self.session_id}] Error broadcasting stats: {e}")

    def flush_audio_to_disk(self):
        """Write current in-memory audio buffers to disk and clear them."""
        # Check if saving is enabled
        if not self.cfg.save_outputs:
            # Just clear buffers and return
            self.original_audio_buffer.seek(0)
            self.original_audio_buffer.truncate(0)
            for buf in self.translated_audio_buffers.values():
                buf.seek(0)
                buf.truncate(0)
            return

        # Create storage directory
        storage_dir = f"storage/sessions/{self.session_id}"
        os.makedirs(storage_dir, exist_ok=True)

        # Flush original audio
        original_path = f"{storage_dir}/original.wav"
        self._save_wav(self.original_audio_buffer, original_path, ELEVEN_STT_SAMPLE_RATE)
        self.original_audio_buffer.seek(0)
        self.original_audio_buffer.truncate(0)

        # Flush translated audio(s)
        for lang, buffer in self.translated_audio_buffers.items():
            translated_path = f"{storage_dir}/translated_{lang}.wav"
            self._save_wav(buffer, translated_path, 16000)
            buffer.seek(0)
            buffer.truncate(0)
        
        # print(f"[{self.session_id}] Flushed audio to disk")

    def save_audio_files(self, db: Session):
        """Finalize audio files and ensure DB records exist."""
        if not self.cfg.save_outputs:
            return

        if not self.user_id or not self.db_session_id:
            print(f"[{self.session_id}] Cannot save audio: missing user_id or db_session_id")
            return

        # 1. Flush any remaining audio
        self.flush_audio_to_disk()
        
        storage_dir = f"storage/sessions/{self.session_id}"
        original_path = f"{storage_dir}/original.wav"

        # 2. Ensure DB records exist (idempotent)
        
        # Check for original
        if os.path.exists(original_path) and os.path.getsize(original_path) > 0:
            exists_original = db.query(AudioFile).filter(
                AudioFile.session_id == self.db_session_id,
                AudioFile.role == "input_original"
            ).first()

            if not exists_original:
                audio_file = AudioFile(
                    id=str(uuid4()),
                    session_id=self.db_session_id,
                    user_id=self.user_id,
                    role="input_original",
                    storage_provider="local",
                    bucket="storage",
                    object_key=f"sessions/{self.session_id}/original.wav",
                    sample_rate=ELEVEN_STT_SAMPLE_RATE,
                    mime_type="audio/wav",
                )
                db.add(audio_file)
                print(f"[{self.session_id}] Created AudioFile record: original")

        # Check for translated audio(s)
        print(f"[{self.session_id}] Checking translated buffers: {list(self.translated_audio_buffers.keys())}")
        for lang in self.translated_audio_buffers.keys():
            translated_path = f"{storage_dir}/translated_{lang}.wav"
            if os.path.exists(translated_path):
                size = os.path.getsize(translated_path)
                print(f"[{self.session_id}] Found {translated_path}: {size} bytes")
                if size > 0:
                    exists_translated = db.query(AudioFile).filter(
                    AudioFile.session_id == self.db_session_id,
                    AudioFile.role == "output_translated",
                    AudioFile.language == lang
                ).first()

                if not exists_translated:
                    audio_file = AudioFile(
                        id=str(uuid4()),
                        session_id=self.db_session_id,
                        user_id=self.user_id,
                        role="output_translated",
                        language=lang,
                        storage_provider="local",
                        bucket="storage",
                        object_key=f"sessions/{self.session_id}/translated_{lang}.wav",
                        sample_rate=16000,
                        mime_type="audio/wav",
                    )
                    db.add(audio_file)
                    print(f"[{self.session_id}] Created AudioFile record: translated ({lang})")

        try:
            db.commit()
        except Exception as e:
            print(f"[{self.session_id}] Error committing audio files: {e}")

    def _save_wav(self, buffer: BytesIO, filepath: str, sample_rate: int):
        """Helper to save BytesIO buffer as WAV file (appending if exists)."""
        buffer.seek(0)
        new_data = buffer.read()
        if len(new_data) == 0:
            return

        if os.path.exists(filepath) and os.path.getsize(filepath) > 0:
            # Append mode
            try:
                with wave.open(filepath, "rb") as wav_in:
                    params = wav_in.getparams()
                    # Ensure parameters match
                    if params.nchannels != 1 or params.sampwidth != 2 or params.framerate != sample_rate:
                        print(f"[{self.session_id}] Warning: Audio params mismatch for append. Overwriting.")
                        # Fallback to overwrite if params mismatch (shouldn't happen usually)
                        pass
                    else:
                        # We can append.
                        # We need to read all frames? No, we can just append bytes to the file 
                        # but we need to update the RIFF header.
                        # Standard wave module doesn't support easy append.
                        # Let's do manual append.
                        pass
                
                # Manual WAV append
                with open(filepath, "r+b") as f:
                    f.seek(0, 2)  # Seek to end
                    file_size = f.tell()
                    # WAV header is 44 bytes.
                    # RIFF chunk size (at offset 4) = file_size - 8
                    # Data chunk size (at offset 40) = file_size - 44
                    
                    f.write(new_data)
                    final_size = f.tell()
                    
                    # Update RIFF chunk size
                    f.seek(4)
                    f.write((final_size - 8).to_bytes(4, 'little'))
                    
                    # Update data chunk size
                    f.seek(40)
                    f.write((final_size - 44).to_bytes(4, 'little'))
                    
                return
            except Exception as e:
                print(f"[{self.session_id}] Error appending WAV: {e}")
                # Fallback to overwrite if append fails? No, that would lose data.
                # Just return?
                return

        # Write new file
        with wave.open(filepath, "wb") as wav_file:
            wav_file.setnchannels(1)  # Mono
            wav_file.setsampwidth(2)  # 16-bit
            wav_file.setframerate(sample_rate)
            wav_file.writeframes(new_data)


class VoiceOut(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    provider: str
    provider_voice_id: str
    kind: str
    language_code: Optional[str] = None

    class Config:
        orm_mode = True


SESSIONS: Dict[str, LiveSession] = {}


def map_lang_to_iso(lang: str | None) -> str | None:
    if not lang:
        return None
    s = lang.strip().lower()
    if s.startswith("en") or "english" in s:
        return "en"
    if s.startswith("es") or "spanish" in s:
        return "es"
    if s.startswith("fr") or "french" in s:
        return "fr"
    if s.startswith("pt") or "portuguese" in s:
        return "pt"
    if s.startswith("ur") or "urdu" in s:
        return "ur"
    # add more as needed
    return None


def check_user_credits(user_id: str, db: Session) -> int:
    """Calculate remaining seconds for a user."""
    # Sum remaining seconds across all valid grants
    # Formula: Sum( (grant.minutes * 60) - grant.seconds_used )
    # This ensures new top-ups are valid even if historical usage is high.
    
    now = datetime.utcnow()
    active_grants = (
        db.query(MinuteGrant)
        .filter(
            MinuteGrant.user_id == user_id,
            or_(
                MinuteGrant.expires_at.is_(None),
                MinuteGrant.expires_at > now,
            ),
        )
        .all()
    )
    
    total_remaining = 0
    for grant in active_grants:
        grant_total_seconds = grant.minutes * 60
        remaining_in_grant = max(grant_total_seconds - grant.seconds_used, 0)
        total_remaining += remaining_in_grant

    return total_remaining


# --------------------
# Helpers
# --------------------

async def resolve_listener_location(session: LiveSession, websocket: WebSocket, ip: str):
    """Resolve IP to location in background and update stats."""
    if ip in ("127.0.0.1", "::1", "localhost"):
        location = "Local Dev, USA"
    else:
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(f"http://ip-api.com/json/{ip}", timeout=5.0)
                data = resp.json()
                if data.get("status") == "success":
                    city = data.get("city", "Unknown")
                    country = data.get("countryCode", "Unknown")
                    location = f"{city}, {country}"
                else:
                    location = "Unknown Location"
        except Exception as e:
            print(f"GeoIP error for {ip}: {e}")
            location = "Unknown Location"
    
    # Update session and broadcast
    if websocket in session.listeners:
        session.listener_locations[websocket] = location
        await session.broadcast_stats()


async def translate_text(text: str, source_lang: str, target_lang: str) -> str:
    """
    Translation using Google Cloud Translation (v2).
    """
    text = text.strip()
    if not text:
        return ""

    # Map descriptive names ("English", "Urdu") to ISO codes
    src_code = map_lang_to_iso(source_lang) or "auto"  # let Google auto-detect if None
    tgt_code = map_lang_to_iso(target_lang) or target_lang  # fallback to raw value

    def _do_translate():
        # Build kwargs ONLY with what the client actually supports
        kwargs = {
            "target_language": tgt_code,
            "format_": "text",
            "model": "base",  # faster, cheaper model
        }
        if src_code != "auto":
            kwargs["source_language"] = src_code

        # text goes in as the first positional argument, not q=...
        result = translate_client.translate(text, **kwargs)
        return result["translatedText"]

    t0 = time.perf_counter()
    try:
        translated = await asyncio.to_thread(_do_translate)
        t1 = time.perf_counter()
        print(
            f"[google-translate] src_len={len(text)} chars, "
            f"latency={(t1 - t0) * 1000:.1f} ms, "
            f"text={translated!r}"
        )
        return translated
    except Exception as e:
        print(f"[google-translate] error: {e}")
        return ""


@app.on_event("startup")
async def warm_up_translation():
    try:
        print("[warmup] starting Google Translate warmup")
        _ = await translate_text("warmup", "English", "Urdu")
        print("[warmup] done")
    except Exception as e:
        print(f"[warmup] failed: {e}")


@app.get("/test-translate")
async def test_translate():
    text = "Hello, my name is Zawahir."
    translated = await translate_text(text, "English", "Urdu")
    return {"original": text, "translated": translated}


async def stream_elevenlabs_tts_async(text: str, voice_id: str):
    """
    Non-blocking wrapper for ElevenLabs TTS.
    Runs the blocking generator in a thread and yields chunks asynchronously.
    """
    def _run_tts() -> List[bytes]:
        try:
            audio_stream = eleven_client.text_to_speech.convert(
                text=text,
                voice_id=voice_id,
                model_id=ELEVEN_TTS_MODEL_ID,
                output_format="pcm_16000",
            )
            # Handle both bytes (sync) and generator (stream)
            if isinstance(audio_stream, bytes):
                return [audio_stream]
            
            chunks = []
            for ch in audio_stream:
                if ch:
                    chunks.append(ch)
            return chunks
        except Exception as e:
            print(f"TTS Error: {e}")
            return []

    # Run blocking I/O in thread
    chunks = await asyncio.to_thread(_run_tts)
    for ch in chunks:
        yield ch


async def save_transcripts_for_segment(session_id_db: str, user_id: str, seg_id: int, original: str, source_lang: str, translations: dict):
    """
    Save transcript segments for all languages. Idempotent - won't create duplicates.
    translations: {lang_code: translated_text}
    """
    from database import SessionLocal
    db = SessionLocal()
    try:
        for lang, translated_text in translations.items():
            # Check if exists
            existing = db.query(TranscriptSegment).filter(
                TranscriptSegment.session_id == session_id_db,
                TranscriptSegment.index_in_session == seg_id,
                TranscriptSegment.translated_lang == lang
            ).first()
            
            if not existing and translated_text:
                segment = TranscriptSegment(
                    session_id=session_id_db,
                    user_id=user_id,
                    index_in_session=seg_id,
                    original_text=original,
                    original_lang=source_lang,
                    translated_text=translated_text,
                    translated_lang=lang,
                )
                db.add(segment)
        
        db.commit()
    except Exception as e:
        print(f"Error saving transcript segments: {e}")
        db.rollback()
    finally:
        db.close()

# --------------------
# Core Realtime handler
# --------------------


async def openai_realtime_handler(session: LiveSession, client_ws: WebSocket):
    """
    ElevenLabs Scribe v2 Realtime -> sentence-level pipeline:
      - STT: ElevenLabs with VAD commit
      - Partial handling: stable-sentence logic
      - For each sentence:
          * broadcast final transcript
          * Fan-out to multiple languages (Translate + TTS)
          * save segment to DB (primary only)
    """
    # Attach host websocket to session (for broadcast_text)
    session.host_ws = client_ws

    lang_code = map_lang_to_iso(session.cfg.source_lang) or "en"
    
    stt_query_params = {
        "model_id": ELEVEN_STT_MODEL_ID,
        "audio_format": "pcm_16000",
        "language_code": lang_code,
        "commit_strategy": "vad",
        "vad_silence_threshold_secs": 0.3,
        "min_silence_duration_ms": 100,
        "min_speech_duration_ms": 100,
        "vad_threshold": 0.2,
        "include_timestamps": "false",
    }
    query_str = "&".join(f"{k}={v}" for k, v in stt_query_params.items())
    stt_url = f"wss://api.elevenlabs.io/v1/speech-to-text/realtime?{query_str}"
    stt_headers = {"xi-api-key": ELEVENLABS_API_KEY}

    # Logical sentence segments counter
    segment_counter = 0

    # NEW: sentences we've already emitted (to avoid duplicates)
    emitted_sentences: set[str] = set()

    # ---------- sentence splitting helpers (stable-sentence logic) ----------

    SENTENCE_END_RE = re.compile(r"[.?!؟。！۔｡][\"')\]]*")

    def split_sentences_and_remainder(text: str) -> tuple[list[str], str]:
        """
        Split text into (full_sentences, remainder).
        full_sentences: each ends with sentence-ending punctuation.
        remainder: trailing text with no final punctuation.
        """
        sentences: list[str] = []
        buf = text

        while True:
            m = SENTENCE_END_RE.search(buf)
            if not m:
                break
            end_idx = m.end()
            sent = buf[:end_idx].strip()
            if sent:
                sentences.append(sent)
            buf = buf[end_idx:].lstrip()

        remainder = buf
        return sentences, remainder

    # ---------- audio forwarding ----------

    # We need a queue to pass audio from client_ws -> stt_ws
    # because stt_ws might change on reconnection.
    audio_queue = asyncio.Queue()

    async def client_reader():
        """Read audio from client and put into queue."""
        print(f"[{session.session_id}] Started client_reader")
        try:
            while True:
                msg = await client_ws.receive()
                if msg["type"] == "websocket.disconnect":
                    # Signal end
                    await audio_queue.put(None)
                    return
                
                if "text" in msg:
                    try:
                        data = json.loads(msg["text"])
                        if data.get("type") == "end_session":
                            print(f"[{session.session_id}] Received end_session command")
                            session.should_end_session = True
                            await audio_queue.put(None)
                            return
                    except Exception:
                        pass

                if "bytes" in msg and msg["bytes"]:
                    raw_bytes = msg["bytes"]
                    # Accumulate original audio for later saving
                    session.original_audio_buffer.write(raw_bytes)
                    await audio_queue.put(raw_bytes)

        except Exception as e:
            print(f"[{session.session_id}] client_reader error: {e}")
            await audio_queue.put(None)

    async def stt_sender(ws_stt):
        """Read from queue and send to CURRENT stt_ws."""
        try:
            while True:
                # Get item, but don't wait forever so we can check cancellation
                try:
                    raw_bytes = await asyncio.wait_for(audio_queue.get(), timeout=1.0)
                except asyncio.TimeoutError:
                    continue
                
                if raw_bytes is None:
                    return # End of stream

                audio_b64 = base64.b64encode(raw_bytes).decode("utf-8")
                await ws_stt.send(
                    json.dumps(
                        {
                            "message_type": "input_audio_chunk",
                            "audio_base_64": audio_b64,
                            "commit": False,  # Eleven VAD decides when to commit
                            "sample_rate": ELEVEN_STT_SAMPLE_RATE,
                        }
                    )
                )
        except Exception as e:
            # If send fails, we should probably put the item back? 
            # Or just let the reconnection handle it. 
            # For now, let's just log.
            print(f"[{session.session_id}] stt_sender error: {e}")
            raise e # Re-raise to trigger reconnection

    async def usage_monitor():
        """Monitor usage and enforce limits."""
        print(f"[{session.session_id}] Started usage_monitor")
        last_flush = time.time()
        
        while not session.should_end_session:
            # 1. Check Limits
            if session.start_time:
                elapsed = (datetime.utcnow() - session.start_time).total_seconds()
                if elapsed >= session.remaining_seconds:
                    print(f"[{session.session_id}] Time limit reached ({elapsed}s >= {session.remaining_seconds}s)")
                    await session.broadcast_text({
                        "type": "error",
                        "message": "Time limit reached. Session ending."
                    })
                    await session.broadcast_text({"type": "end_session"})
                    session.should_end_session = True
                    return
            
            # 2. Periodic Flush (every 60 seconds)
            if time.time() - last_flush > 60:
                session.flush_audio_to_disk()
                last_flush = time.time()

            await asyncio.sleep(5) # Check every 5 seconds

    # ---------- per-sentence pipeline ----------

    async def handle_output_segment(session: LiveSession, seg_id: int, transcript: str, out_cfg: OutputConfig, is_primary: bool):
        """
        Process one output language: Translate -> TTS -> Stream -> Save (if primary).
        """
        # 1) Translation
        translated = await translate_text(
            transcript,
            session.cfg.source_lang,
            out_cfg.target_lang,
        )
        if not translated:
            return

        # Broadcast translation to listeners of THIS language + Host
        await session.broadcast_text(
            {
                "type": "translation",
                "segment_id": seg_id,
                "text": translated,
                "lang": out_cfg.target_lang
            },
            target_lang=out_cfg.target_lang
        )
        
        # Send to Host (so they see the translation)
        if session.host_ws:
             try:
                await session.host_ws.send_json({
                    "type": "translation",
                    "segment_id": seg_id,
                    "text": translated,
                    "lang": out_cfg.target_lang
                })
             except Exception:
                 pass

        # 2) TTS streaming (Non-blocking)
        try:
            async for audio_chunk in stream_elevenlabs_tts_async(
                translated,
                out_cfg.voice_id,
            ):
                # Accumulate translated audio for saving later
                if out_cfg.target_lang in session.translated_audio_buffers:
                    chunk_size = len(audio_chunk)
                    session.translated_audio_buffers[out_cfg.target_lang].write(audio_chunk)
                else:
                    print(f"[{session.session_id}] Warning: No buffer for {out_cfg.target_lang}")
                
                # Stream to listeners of THIS language
                await session.broadcast_audio(audio_chunk, target_lang=out_cfg.target_lang)
        except Exception as e:
            print(f"[{session.session_id}] Error sending audio chunk for {out_cfg.target_lang}: {e}")

        return translated

    async def fan_out_segment(session: LiveSession, seg_id: int, sentence: str):
        """Spawn tasks for each output language."""
        translations = {}
        
        async def process_lang(out_cfg, is_primary):
            try:
                res = await handle_output_segment(session, seg_id, sentence, out_cfg, is_primary)
                if res:
                    translations[out_cfg.target_lang] = res
            except Exception as e:
                print(f"[{session.session_id}] Error processing {out_cfg.target_lang}: {e}")

        tasks = [
            process_lang(out_cfg, i == 0)
            for i, out_cfg in enumerate(session.outputs)
        ]
        
        await asyncio.gather(*tasks, return_exceptions=True)
        
        # Save transcripts (once all translations done)
        if session.cfg.save_outputs and session.db_session_id and session.user_id and translations:
            await save_transcripts_for_segment(
                session.db_session_id,
                session.user_id,
                seg_id,
                sentence,
                session.cfg.source_lang,
                translations
            )

    async def emit_sentence(sentence: str):
        """
        Emit one logical sentence segment: broadcast + fan-out.
        """
        nonlocal segment_counter

        sentence = sentence.strip()
        if not sentence:
            return

        # 🔴 DEDUPE: skip if we already processed this exact sentence
        if sentence in emitted_sentences:
            print(f"[{session.session_id}] DUP sentence ignored: {sentence!r}")
            return
        emitted_sentences.add(sentence)

        segment_counter += 1
        session.segment_counter = segment_counter
        seg_id = segment_counter

        print(f"[{session.session_id}] [seg {seg_id}] SENTENCE: {sentence}")

        # Broadcast final transcript for this sentence to ALL (Host + All Listeners)
        await session.broadcast_text(
            {
                "type": "transcription",
                "segment_id": seg_id,
                "text": sentence,
                "is_final": True,
            },
            target_lang=None # Send to all
        )

        # Fan-out translation/TTS
        await fan_out_segment(session, seg_id, sentence)


    async def flush_from_text(text: str, emitted_count: int) -> None:
        """
        On commit or session end, flush any remaining sentences + trailing fragment.
        emitted_count: how many full sentences we already emitted in this VAD segment.
        """
        sentences, remainder = split_sentences_and_remainder(text)

        # Emit any unseen full sentences
        for i in range(emitted_count, len(sentences)):
            await emit_sentence(sentences[i])

        # Emit leftover fragment (last partial sentence), if any
        if remainder.strip():
            await emit_sentence(remainder.strip())

    # ---------- STT loop with Auto-Reconnect ----------
    
    async def stt_connection_loop():
        retry_count = 0
        max_retries = 10  # Increase slightly, but enforce limit

        while not session.should_end_session:
            try:
                if retry_count > max_retries:
                    print(f"[{session.session_id}] Max retries reached. Ending session.")
                    await session.broadcast_text({"type": "error", "message": "Connection stability issues. Session ended."})
                    session.should_end_session = True
                    break

                wait_time = min(2 ** retry_count, 30) if retry_count > 0 else 0
                if wait_time > 0:
                    print(f"[{session.session_id}] Waiting {wait_time}s before reconnect...")
                    await asyncio.sleep(wait_time)

                print(f"[{session.session_id}] Connecting to ElevenLabs STT (attempt {retry_count+1})...")
                async with websockets.connect(stt_url, additional_headers=stt_headers) as stt_ws:
                    print(f"[{session.session_id}] Connected to ElevenLabs STT")
                    # Do not reset retry_count immediately. 
                    # Only reset if we stay connected for a while, or after successful handshake?
                    # For simplicity, we reset after successful session_started.
                    
                    # Notify client
                    await client_ws.send_json(
                        {
                            "type": "connection_status",
                            "status": "connected",
                        }
                    )

                    # Consume initial session_started
                    try:
                        first_msg = await stt_ws.recv()
                        evt = json.loads(first_msg)
                        if evt.get("message_type") == "session_started":
                             retry_count = 0 # Success! Reset retries.
                        else:
                            print(f"[{session.session_id}] First STT event: {evt}")
                    except Exception as e:
                        print(f"[{session.session_id}] Error reading session_started: {e}")
                        raise e # Trigger reconnect

                    # Start sender task
                    sender_task = asyncio.create_task(stt_sender(stt_ws))
                    
                    # Receiver loop
                    emitted_count = 0
                    last_partial_text = ""
                    last_partial_broadcast = ""

                    try:
                        async for raw in stt_ws:
                            event = json.loads(raw)
                            mtype = event.get("message_type")
                            text = (event.get("text") or "").strip()

                            if mtype in ("partial_transcript", "partialTranscript"):
                                if not text: continue
                                if text == last_partial_broadcast: continue
                                
                                last_partial_text = text
                                last_partial_broadcast = text
                                
                                await session.broadcast_text({
                                    "type": "transcription",
                                    "text": text,
                                    "is_final": False,
                                })
                                
                                sentences, remainder = split_sentences_and_remainder(text)
                                stable_count = max(len(sentences) - 1, 0)
                                if stable_count > emitted_count:
                                    for i in range(emitted_count, stable_count):
                                        await emit_sentence(sentences[i])
                                    emitted_count = stable_count

                            elif mtype in ("committed_transcript", "committedTranscript"):
                                if not text: text = last_partial_text
                                if text:
                                    await flush_from_text(text, emitted_count)
                                emitted_count = 0
                                last_partial_text = ""
                                last_partial_broadcast = ""

                            elif mtype == "scribeError":
                                print(f"[{session.session_id}] STT error: {event}")
                    
                    finally:
                        sender_task.cancel()
                        try:
                            await sender_task
                        except asyncio.CancelledError:
                            pass

            except Exception as e:
                print(f"[{session.session_id}] stt_ws loop error: {e}")
                retry_count += 1

                if retry_count > max_retries:
                    print(f"[{session.session_id}] Max retries reached. Ending session.")
                    break
                await asyncio.sleep(min(2 ** retry_count, 30)) # Exponential backoff

        # End of session cleanup
        session.should_end_session = True

    # Run all loops
    # Use FIRST_COMPLETED so that if client disconnects (client_reader returns),
    # we cancel the other tasks (stt loop, usage monitor) immediately.
    # This prevents "zombie" sessions that keep recording usage after disconnect.
    tasks = [
        asyncio.create_task(client_reader()),
        asyncio.create_task(stt_connection_loop()),
        asyncio.create_task(usage_monitor())
    ]
    try:
        done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in pending:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
    except Exception as e:
        print(f"[{session.session_id}] Error in handler tasks: {e}")
        for task in tasks:
            task.cancel()



# --------------------
# Endpoints
# --------------------


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/live/sessions")
def create_live_session(
    cfg: LiveSessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Check credits
    remaining_seconds = check_user_credits(current_user.id, db)
    if remaining_seconds <= 0:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Insufficient minutes. Please upgrade your plan."
        )

    session_id = os.urandom(4).hex()

    # Create database session record
    db_session_id = str(uuid4())
    
    # Prepare output config for DB
    output_config_list = [out.dict() for out in cfg.outputs]

    # Use primary output for DB record for now (backward compatibility)
    primary_out = cfg.outputs[0] if cfg.outputs else None
    target_lang = primary_out.target_lang if primary_out else "es"
    
    db_session = TranslationSession(
        id=db_session_id,
        user_id=current_user.id,
        source_language=cfg.source_lang,
        target_language=target_lang,
        # Note: target_voice_id is optional - we're using cfg.voice_id directly for ElevenLabs
        output_config=output_config_list,           # Save full config
        mode="live",
        status="running",
        started_at=datetime.utcnow(),
    )
    db.add(db_session)
    db.commit()

    # Create in-memory session with user and DB linking
    session = LiveSession(
        session_id=session_id,
        cfg=cfg,
        user_id=current_user.id,
        db_session_id=db_session_id,
        remaining_seconds=remaining_seconds,
    )
    SESSIONS[session_id] = session

    ws_url = f"wss://shoutcastvoice.ai/ws/live/{session_id}"

    return {
        "session_id": session_id,
        "websocket_url": ws_url,
    }


@app.get("/live/sessions/{session_id}/outputs", response_model=List[OutputConfig])
def get_session_outputs(
    session_id: str,
    db: Session = Depends(get_db),
):
    """
    Return the list of configured outputs for a session.
    1. Check active in-memory sessions (by short ID).
    2. Check database for past sessions (by UUID).
    """
    # 1. Try in-memory (Live)
    session = SESSIONS.get(session_id)
    if session:
        return session.outputs

    # 2. Try DB (Past/Recording) - session_id here is likely the UUID
    try:
        db_session = db.query(TranslationSession).filter(TranslationSession.id == session_id).first()
        if db_session:
            # If we have the new config, use it
            if db_session.output_config:
                return [OutputConfig(**out) for out in db_session.output_config]
            
            # Fallback for legacy sessions (single target)
            return [
                OutputConfig(
                    target_lang=db_session.target_language,
                    voice_id=db_session.target_voice_id or "default",
                    label=db_session.target_language.upper()
                )
            ]
    except Exception as e:
        print(f"Error fetching outputs from DB: {e}")

    raise HTTPException(status_code=404, detail="Session not found")


@app.websocket("/ws/live/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    await websocket.accept()
    
    # 1. Try to get from memory
    session = SESSIONS.get(session_id)
    
    # 2. If not in memory, try to resume from DB
    if not session:
        # TODO: Implement resume from DB by storing session_code in TranslationSession
        # For now, we rely on the session being in memory (SESSIONS dict)
        await websocket.close(code=1008)
        return

    if not session:
        await websocket.close(code=1008)
        return

    print(f"[{session_id}] Client connected")

    # Start tracking time if not already started (resume doesn't reset start time? 
    # Actually for accurate billing we should track *session duration* this time.
    # But for simplicity let's just set start_time if it's None.
    # If we resume, we need to account for previous usage?
    # No, MinuteUsage is recorded per session-segment (connection).
    # So we just track this connection's duration.
    # Wait, check_user_credits sums ALL MinuteUsage.
    # So if we record usage on disconnect, the next check_user_credits will be correct.
    # So we just need to know how much is remaining *now*.
    # We should re-check credits on connect? Yes.
    
    # Re-check credits on connect to be safe
    from database import SessionLocal
    db_check = SessionLocal()
    try:
        if session.user_id:
            rem = check_user_credits(session.user_id, db_check)
            session.remaining_seconds = rem
            if rem <= 0:
                await websocket.close(code=4002, reason="Insufficient credits")
                return
    finally:
        db_check.close()

    session.start_time = datetime.utcnow()

    try:
        await openai_realtime_handler(session, websocket)
    except Exception as e:
        print(f"[{session_id}] Session error: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
    finally:
        print(f"[{session_id}] Client disconnected")

        # Save audio files and update session status
        if session.db_session_id:
            from database import SessionLocal

            db = SessionLocal()
            try:
                # Save audio files
                session.save_audio_files(db)

                # Update session status
                db_session = (
                    db.query(TranslationSession)
                    .filter(TranslationSession.id == session.db_session_id)
                    .first()
                )
                if db_session:
                    # Only mark completed if explicitly requested
                    if session.should_end_session:
                        db_session.status = "completed"
                        db_session.ended_at = datetime.utcnow()
                        print(f"[{session_id}] Updated session status to completed")
                    else:
                        db_session.status = "paused"
                        print(f"[{session_id}] Updated session status to paused")
                    
                    db_session.total_segments = session.segment_counter
                    db.commit()

                    # Record Usage
                    if session.start_time:
                        duration = (datetime.utcnow() - session.start_time).total_seconds()
                        actual_seconds = int(duration)
                        
                        # Multiply by number of output languages (TTS cost multiplier)
                        language_count = len(session.outputs) if session.outputs else 1
                        usage_seconds = actual_seconds * language_count
                        
                        if usage_seconds > 0:
                            # 1. Record basic usage history
                            usage_record = MinuteUsage(
                                user_id=session.user_id,
                                session_id=session.db_session_id,
                                seconds_used=usage_seconds
                            )
                            db.add(usage_record)

                            # 2. Draw down from active grants
                            # Find grants that have remaining time, ordered by granted_at ASC (Oldest First)
                            now = datetime.utcnow()
                            active_grants = (
                                db.query(MinuteGrant)
                                .filter(
                                    MinuteGrant.user_id == session.user_id,
                                    or_(
                                        MinuteGrant.expires_at.is_(None),
                                        MinuteGrant.expires_at > now,
                                    ),
                                )
                                .order_by(MinuteGrant.granted_at.asc())
                                .all()
                            )
                            
                            remaining_to_deduct = usage_seconds
                            
                            for grant in active_grants:
                                if remaining_to_deduct <= 0:
                                    break
                                
                                grant_total_seconds = grant.minutes * 60
                                grant_remaining = max(grant_total_seconds - grant.seconds_used, 0)
                                
                                if grant_remaining > 0:
                                    deduction = min(remaining_to_deduct, grant_remaining)
                                    grant.seconds_used += deduction
                                    remaining_to_deduct -= deduction
                                    db.add(grant)

                            db.commit()
                            print(f"[{session_id}] Recorded {usage_seconds}s usage ({actual_seconds}s x {language_count} languages)")
                            
                            # Update session total input seconds (actual duration, not multiplied)
                            if db_session.total_input_seconds is None:
                                db_session.total_input_seconds = 0
                            db_session.total_input_seconds += actual_seconds
                            db.commit()

            except Exception as e:
                print(f"[{session_id}] Error saving session data: {e}")
                db.rollback()
            finally:
                db.close()

        # Only remove from memory if completed
        if session.should_end_session:
            if session_id in SESSIONS:
                del SESSIONS[session_id]
        else:
            print(f"[{session_id}] Session paused (kept in memory)")

        try:
            await websocket.close()
        except Exception:
            pass


@app.websocket("/ws/listen/{session_id}")
async def websocket_listen(websocket: WebSocket, session_id: str, lang: Optional[str] = None):
    await websocket.accept()
    session = SESSIONS.get(session_id)
    if not session:
        await websocket.close(code=4004, reason="Session not found")
        return

    # Add to general listeners list (for cleanup/counting)
    session.listeners.append(websocket)
    
    # Add to specific language group
    if lang and lang in session.listeners_by_lang:
        session.listeners_by_lang[lang].append(websocket)
        print(f"[{session_id}] New listener connected for lang={lang}")
    else:
        # If no lang or invalid lang, add to original/default
        session.listeners_original.append(websocket)
        print(f"[{session_id}] New listener connected (original/default)")

    print(f"[{session_id}] Total listeners: {len(session.listeners)}")

    # Resolve location in BACKGROUND (Non-blocking)
    try:
        # Try X-Forwarded-For first (if behind proxy), else client host
        forwarded = websocket.headers.get("x-forwarded-for")
        if forwarded:
            client_ip = forwarded.split(",")[0].strip()
        else:
            client_ip = websocket.client.host
            
        # Fire and forget task
        asyncio.create_task(resolve_listener_location(session, websocket, client_ip))
    except Exception as e:
        print(f"[{session_id}] Location resolution init error: {e}")

    try:
        while True:
            # Keep connection open to receive broadcasts
            await websocket.receive_text()
    except Exception:
        pass
    finally:
        if session:
            session.remove_listener(websocket)
            # Fire and forget stats update on disconnect
            asyncio.create_task(session.broadcast_stats())
        print(f"[{session_id}] Listener disconnected")
