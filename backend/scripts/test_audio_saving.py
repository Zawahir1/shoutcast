import sys
import os
import io
from uuid import uuid4
from datetime import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import DATABASE_URL, Base
from models import User, TranslationSession, AudioFile

# Mock google.cloud.translate_v2 to avoid credentials error
import sys
from unittest.mock import MagicMock
sys.modules["google.cloud"] = MagicMock()
sys.modules["google.cloud.translate_v2"] = MagicMock()

from main import LiveSession, LiveSessionCreate, OutputConfig

# Mock DB session
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
db = SessionLocal()

def test_audio_saving():
    print("Testing audio saving logic...")
    
    # 1. Create a dummy user and session in DB
    user = db.query(User).first()
    if not user:
        print("No user found. Creating dummy user.")
        user = User(id=str(uuid4()), email="test@example.com", hashed_password="pw")
        db.add(user)
        db.commit()
        
    session_id = str(uuid4())
    db_session = TranslationSession(
        id=session_id,
        user_id=user.id,
        source_language="en",
        target_language="es",
        status="active",
        mode="live",
        started_at=datetime.utcnow()
    )
    db.add(db_session)
    db.commit()
    print(f"Created DB session: {session_id}")
    
    # 2. Create LiveSession instance
    cfg = LiveSessionCreate(
        source_lang="en",
        outputs=[OutputConfig(target_lang="es", voice_id="voice1"), OutputConfig(target_lang="fr", voice_id="voice2")],
        save_outputs=True
    )
    
    live_session = LiveSession(
        session_id=session_id, # Use same ID for simplicity
        cfg=cfg,
        user_id=user.id,
        db_session_id=session_id,
        remaining_seconds=1000
    )
    
    # 3. Simulate audio data
    print("Simulating audio data...")
    dummy_audio = b'\x00\x01' * 1000 # 2000 bytes of silence/noise
    
    # Write to 'es' buffer
    if 'es' in live_session.translated_audio_buffers:
        live_session.translated_audio_buffers['es'].write(dummy_audio)
        print("Wrote to 'es' buffer")
    else:
        print("Error: 'es' buffer not found")
        
    # Write to 'fr' buffer
    if 'fr' in live_session.translated_audio_buffers:
        live_session.translated_audio_buffers['fr'].write(dummy_audio)
        print("Wrote to 'fr' buffer")

    # 4. Call save_audio_files
    print("Calling save_audio_files...")
    live_session.save_audio_files(db)
    
    # 5. Verify DB records
    print("Verifying DB records...")
    audio_files = db.query(AudioFile).filter(AudioFile.session_id == session_id).all()
    
    for af in audio_files:
        print(f"Found AudioFile: Role={af.role}, Lang={af.language}, Key={af.object_key}")
        
    if len(audio_files) == 2: # Should have es and fr (original is empty so skipped)
        print("SUCCESS: Found 2 audio files.")
    else:
        print(f"FAILURE: Found {len(audio_files)} audio files (expected 2).")

if __name__ == "__main__":
    try:
        test_audio_saving()
    except Exception as e:
        print(f"Test failed with error: {e}")
        import traceback
        traceback.print_exc()
