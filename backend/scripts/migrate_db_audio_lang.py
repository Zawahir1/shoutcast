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
        print("Adding 'language' column to 'audio_files'...")
        try:
            conn.execute(text("ALTER TABLE audio_files ADD COLUMN language VARCHAR(16)"))
            print("Column added successfully.")
        except Exception as e:
            if "already exists" in str(e):
                print("Column 'language' already exists.")
            else:
                print(f"Error adding column: {e}")
            
        conn.commit()
        print("Migration complete.")

if __name__ == "__main__":
    migrate()
