import sys
import os
from datetime import datetime, timedelta
# Add parent dir to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import SessionLocal
from models import User, MinuteGrant, MinuteUsage
from sqlalchemy import or_, func

def check_credits(db, user_id):
    now = datetime.utcnow()
    active_grants = (
        db.query(MinuteGrant)
        .filter(
            MinuteGrant.user_id == user_id,
            or_(
                MinuteGrant.expires_at.is_(None),
                MinuteGrant.expires_at > now,
            ),
        )
        .all()
    )
    total_remaining = 0
    for grant in active_grants:
        g_rem = max((grant.minutes * 60) - grant.seconds_used, 0)
        total_remaining += g_rem
    return total_remaining

def main():
    import uuid
    db = SessionLocal()
    try:
        # 1. Create Test User
        user_id = str(uuid.uuid4())
        user = User(id=user_id, email=f"{user_id}@example.com", status="active")
        db.add(user)
        db.commit()
        print(f"Created user {user_id}")

        # 2. Simulate High Lifetime Usage (Old System)
        # Create a grant that is effectively "gone" or just raw usage
        # Let's say they used 1000 minutes in the past
        past_usage = MinuteUsage(
            user_id=user_id,
            seconds_used=1000 * 60,
            created_at=datetime.utcnow() - timedelta(days=365)
        )
        db.add(past_usage)
        db.commit()
        print("Added 1000 minutes of historical usage")

        # 3. Grant New Topup (10 mins)
        new_grant = MinuteGrant(
            user_id=user_id,
            minutes=10,
            source="test_topup",
            granted_at=datetime.utcnow(),
            seconds_used=0
        )
        # Note: 'minutes_used' isn't the column, 'seconds_used' is the new one. Check defaults.
        # SQLAlchemy default=0 should work even if not specified
        db.add(new_grant)
        db.commit()
        
        # Reload grant to ensure default applied
        db.refresh(new_grant)
        print(f"Granted 10 minutes. Grant ID: {new_grant.id}. Seconds Used: {new_grant.seconds_used}")

        # 4. Check Credits
        remaining = check_credits(db, user_id)
        print(f"Remaining Seconds: {remaining}")
        
        if remaining == 600:
            print("PASS: Remaining is 600s (10 mins) despite 1000 mins lifetime usage.")
        else:
            print(f"FAIL: Remaining is {remaining}s (Expected 600s)")

        # 5. Simulate Usage Drawdown (1 minute)
        # Manually update seconds_used as if the backend did it
        new_grant.seconds_used += 60
        db.add(new_grant)
        db.commit()
        print("Simulated 1 minute usage on the grant.")

        # 6. Check Credits Again
        remaining_2 = check_credits(db, user_id)
        if remaining_2 == 540:
            print("PASS: Remaining is 540s (9 mins) after 1 min usage.")
        else:
            print(f"FAIL: Remaining is {remaining_2}s (Expected 540s)")

    except Exception as e:
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    main()
