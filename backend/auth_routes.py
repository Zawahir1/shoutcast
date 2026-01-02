# auth_routes.py
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from jose import JWTError

from database import get_db
from models import User
from schemas import (
    UserCreate,
    UserLogin,
    UserOut,
    TokenPair,
    PasswordResetRequest,
    PasswordResetConfirm,
)
from auth_utils import (
    hash_password,
    verify_password,
    create_access_token,
    create_password_reset_token,
    decode_token,
)

router = APIRouter(prefix="/auth", tags=["auth"])


# -------------
# Register
# -------------
@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        id=str(uuid4()),
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        role="user",
        status="active",
    )

    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Email already registered")
    db.refresh(user)
    return user


# -------------
# Login
# -------------
@router.post("/login", response_model=TokenPair)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"User status is {user.status}",
        )

    access_token = create_access_token(
        subject=str(user.id),
        extra_claims={"role": user.role},
    )

    return TokenPair(
        access_token=access_token,
        refresh_token=None,  # can add later
        user=user,
    )


# -------------
# Logout
# -------------
@router.post("/logout")
def logout():
    """
    Stateless JWT: the backend can't truly revoke the token
    without a token store/blacklist.

    Frontend should just delete the stored token.
    This endpoint exists for symmetry / analytics hooks.
    """
    return {"detail": "Logged out"}


# -------------
# Request password reset
# -------------
@router.post("/request-password-reset")
def request_password_reset(
    payload: PasswordResetRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == payload.email).first()

    # For security, don't reveal if user exists or not
    if not user:
        return {
            "detail": "If that account exists, a reset link will be sent shortly."
        }

    token = create_password_reset_token(str(user.id))

    # TODO: send token via email in production.
    # For now, return it so you can test quickly.
    return {
        "detail": "Password reset token generated (in production this would be emailed).",
        "reset_token": token,
    }


# -------------
# Confirm password reset
# -------------
@router.post("/reset-password")
def reset_password(
    payload: PasswordResetConfirm,
    db: Session = Depends(get_db),
):
    try:
        data = decode_token(payload.token)
    except JWTError:
        raise HTTPException(status_code=400, detail="Invalid or expired token")

    if data.get("type") != "password_reset":
        raise HTTPException(status_code=400, detail="Invalid token type")

    user_id = data.get("sub")
    if not user_id:
        raise HTTPException(status_code=400, detail="Invalid token payload")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(payload.new_password)
    db.commit()

    return {"detail": "Password updated successfully"}
