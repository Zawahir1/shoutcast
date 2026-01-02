import sys
import os
from sqlalchemy import text, inspect

# Add parent directory to path to import database.py
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import SessionLocal, engine

def fix_schema():
    print("Checking database schema...")
    inspector = inspect(engine)
    columns = [c['name'] for c in inspector.get_columns('minute_grants')]
    
    if 'seconds_used' in columns:
        print("SUCCESS: Column 'seconds_used' already exists.")
        return

    print("Column missing. Applying patch...")
    db = SessionLocal()
    try:
        # PostgreSQL specific 'IF NOT EXISTS' check is safe
        db.execute(text("ALTER TABLE minute_grants ADD COLUMN IF NOT EXISTS seconds_used INTEGER NOT NULL DEFAULT 0;"))
        db.commit()
        print("SUCCESS: Column 'seconds_used' added successfully.")
    except Exception as e:
        print(f"FAILED: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    fix_schema()
