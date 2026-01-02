#!/usr/bin/env python3
"""
Script to update admin user role.
"""
import sys
import os

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy.orm import Session
from database import SessionLocal
from models import User

def update_admin_role():
    """Update admin user role to 'admin'."""
    db: Session = SessionLocal()
    
    try:
        # Find admin user
        admin_user = db.query(User).filter(User.email == "admin@shoutcastvoice.ai").first()
        
        if not admin_user:
            print("Error: Admin user not found!")
            return
        
        print(f"Found admin user: {admin_user.email}")
        print(f"Current role: {admin_user.role}")
        
        # Update role
        admin_user.role = "admin"
        db.commit()
        
        print("✓ Successfully updated role to 'admin'")
        print(f"  User ID: {admin_user.id}")
        print(f"  Email: {admin_user.email}")
        print(f"  Role: {admin_user.role}")
        
    except Exception as e:
        print(f"Error updating admin role: {e}")
        db.rollback()
        raise
    finally:
        db.close()

if __name__ == "__main__":
    update_admin_role()
