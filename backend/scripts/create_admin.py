#!/usr/bin/env python3
"""
Script to create an admin user for Shoutcast Voice AI.
"""
import sys
import os
from uuid import uuid4

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy.orm import Session
from database import SessionLocal
from models import User
from auth_utils import hash_password

def create_admin_user():
    """Create admin user with specified credentials."""
    db: Session = SessionLocal()
    
    try:
        # Check if admin already exists
        existing_admin = db.query(User).filter(User.email == "admin@shoutcastvoice.ai").first()
        
        if existing_admin:
            print(f"Admin user already exists with ID: {existing_admin.id}")
            print("Email: admin@shoutcastvoice.ai")
            
            # Update password if needed
            update = input("Do you want to update the password? (y/n): ").lower()
            if update == 'y':
                existing_admin.password_hash = hash_password("Steve1234")
                db.commit()
                print("Password updated successfully!")
            return
        
        # Create new admin user
        admin_user = User(
            id=str(uuid4()),
            email="admin@shoutcastvoice.ai",
            password_hash=hash_password("Steve1234"),
            role="admin",
            status="active"
        )
        
        db.add(admin_user)
        db.commit()
        
        print("✓ Admin user created successfully!")
        print(f"  ID: {admin_user.id}")
        print(f"  Email: admin@shoutcastvoice.ai")
        print(f"  Password: Steve1234")
        print("\nIMPORTANT: Change this password after first login!")
        
    except Exception as e:
        print(f"Error creating admin user: {e}")
        db.rollback()
        raise
    finally:
        db.close()

if __name__ == "__main__":
    create_admin_user()
