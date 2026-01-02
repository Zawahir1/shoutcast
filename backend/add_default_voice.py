"""
Script to add default ElevenLabs voices to the database.
Usage: python add_default_voice.py
"""

import sys
from uuid import uuid4
from datetime import datetime

# Add parent directory to path to import from the project
sys.path.insert(0, '.')

from database import SessionLocal
from models import Voice


def add_default_voice(name: str, elevenlabs_voice_id: str, description: str = None, language_code: str = None):
    """
    Add a system default voice to the database.
    
    Args:
        name: Display name for the voice
        elevenlabs_voice_id: ElevenLabs provider voice ID
        description: Optional description
        language_code: Optional language code (e.g., 'en', 'es')
    """
    db = SessionLocal()
    try:
        # Check if voice already exists
        existing = db.query(Voice).filter(
            Voice.provider_voice_id == elevenlabs_voice_id
        ).first()
        
        if existing:
            print(f"❌ Voice '{name}' with ID '{elevenlabs_voice_id}' already exists!")
            return
        
        # Create new voice
        voice = Voice(
            id=str(uuid4()),
            provider="elevenlabs",
            provider_voice_id=elevenlabs_voice_id,
            name=name,
            description=description,
            kind="system_default",
            owner_user_id=None,  # System voices have no owner
            language_code=language_code,
            is_active=True
        )
        
        db.add(voice)
        db.commit()
        
        print(f"✅ Successfully added voice: {name}")
        print(f"   ID: {voice.id}")
        print(f"   ElevenLabs ID: {elevenlabs_voice_id}")
        
    except Exception as e:
        print(f"❌ Error adding voice: {e}")
        db.rollback()
    finally:
        db.close()


def list_all_voices():
    """List all voices in the database."""
    db = SessionLocal()
    try:
        voices = db.query(Voice).filter(Voice.deleted_at.is_(None)).all()
        
        if not voices:
            print("No voices found in database.")
            return
        
        print(f"\n📋 Found {len(voices)} voice(s):\n")
        for v in voices:
            print(f"  • {v.name}")
            print(f"    ID: {v.id}")
            print(f"    ElevenLabs ID: {v.provider_voice_id}")
            print(f"    Kind: {v.kind}")
            print(f"    Language: {v.language_code or 'N/A'}")
            print()
    finally:
        db.close()


if __name__ == "__main__":
    print("=" * 60)
    print("Add Default Voice to Database")
    print("=" * 60)
    
    # Interactive mode
    print("\nEnter voice details (or 'list' to see all voices, 'exit' to quit):")
    
    while True:
        command = input("\nCommand (add/list/exit): ").strip().lower()
        
        if command == "exit":
            print("Goodbye!")
            break
        
        elif command == "list":
            list_all_voices()
        
        elif command == "add":
            name = input("Voice Name: ").strip()
            if not name:
                print("❌ Name is required!")
                continue
            
            elevenlabs_id = input("ElevenLabs Voice ID: ").strip()
            if not elevenlabs_id:
                print("❌ ElevenLabs Voice ID is required!")
                continue
            
            description = input("Description (optional): ").strip() or None
            language = input("Language Code (e.g., en, es) (optional): ").strip() or None
            
            add_default_voice(name, elevenlabs_id, description, language)
        
        else:
            print("❌ Unknown command. Use 'add', 'list', or 'exit'")
