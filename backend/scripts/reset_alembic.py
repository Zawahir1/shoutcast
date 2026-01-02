from database import SessionLocal
from sqlalchemy import text

def reset_alembic():
    db = SessionLocal()
    try:
        print("Clearing alembic_version table...")
        db.execute(text("DELETE FROM alembic_version;"))
        db.commit()
        print("Cleared.")
    except Exception as e:
        print(f"Error: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    reset_alembic()
