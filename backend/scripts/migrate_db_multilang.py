import sys
import os
from sqlalchemy import create_engine, text

# Add parent directory to path so we can import database config if needed
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import DATABASE_URL

def migrate():
    print(f"Connecting to database...")
    engine = create_engine(DATABASE_URL)
    
    with engine.connect() as conn:
        print("Dropping old constraint 'uq_segment_index_per_session'...")
        try:
            conn.execute(text("ALTER TABLE transcript_segments DROP CONSTRAINT uq_segment_index_per_session"))
            print("Old constraint dropped.")
        except Exception as e:
            print(f"Warning: Could not drop old constraint (might not exist): {e}")

        print("Adding new constraint 'uq_segment_index_lang'...")
        try:
            conn.execute(text("""
                ALTER TABLE transcript_segments 
                ADD CONSTRAINT uq_segment_index_lang 
                UNIQUE (session_id, index_in_session, translated_lang)
            """))
            print("New constraint added.")
        except Exception as e:
            print(f"Error adding new constraint: {e}")
            
        conn.commit()
        print("Migration complete.")

if __name__ == "__main__":
    migrate()
