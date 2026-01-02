import sys
import os
from sqlalchemy import create_engine, text
import json

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import DATABASE_URL

def check_sessions():
    print(f"Connecting to database...")
    engine = create_engine(DATABASE_URL)
    
    with engine.connect() as conn:
        print("Checking recent sessions...")
        result = conn.execute(text("SELECT id, output_config, status, created_at FROM translation_sessions ORDER BY created_at DESC LIMIT 5"))
        rows = result.fetchall()
        if not rows:
            print("No sessions found.")
        else:
            for row in rows:
                print(f"ID: {row.id}, Status: {row.status}, Created: {row.created_at}")
                print(f"Config: {row.output_config}")
                print("-" * 20)

if __name__ == "__main__":
    check_sessions()
