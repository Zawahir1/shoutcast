from database import SessionLocal
from sqlalchemy import text

def migrate():
    db = SessionLocal()
    try:
        # Check if column exists strictly by trying to select it or query schema info. 
        # But simpler is "ADD COLUMN IF NOT EXISTS" for Postgres.
        print("Migrating schema...")
        db.execute(text("ALTER TABLE minute_grants ADD COLUMN IF NOT EXISTS seconds_used INTEGER NOT NULL DEFAULT 0;"))
        db.commit()
        print("Migration successful: Added seconds_used to minute_grants.")
    except Exception as e:
        print(f"Migration failed: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    migrate()
