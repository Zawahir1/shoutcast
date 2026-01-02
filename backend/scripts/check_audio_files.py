import sys
import os
from sqlalchemy import create_engine, text

# Add parent directory to path so we can import database config if needed
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import DATABASE_URL

def check_audio_files():
    print(f"Connecting to database...")
    engine = create_engine(DATABASE_URL)
    
    with engine.connect() as conn:
        print("Checking recent audio files...")
        result = conn.execute(text("SELECT id, session_id, role, language, object_key FROM audio_files ORDER BY created_at DESC LIMIT 10"))
        rows = result.fetchall()
        if not rows:
            print("No audio files found.")
        else:
            for row in rows:
                print(f"ID: {row.id}, Session: {row.session_id}, Role: {row.role}, Lang: {row.language}, Key: {row.object_key}")

if __name__ == "__main__":
    check_audio_files()
