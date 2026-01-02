import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from database import engine
from sqlalchemy import inspect

def inspect_db():
    inspector = inspect(engine)
    columns = inspector.get_columns('minute_grants')
    print("Columns in minute_grants:")
    for c in columns:
        print(f"- {c['name']} ({c['type']})")

if __name__ == "__main__":
    inspect_db()
