# auth_utils.py
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from jose import jwt, JWTError
from passlib.context import CryptContext

from sqlalchemy.orm import Session

from database import get_db
from models import User

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer


# --------------------
# Password hashing
# --------------------
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str | None) -> bool:
    if not hashed_password:
        return False
    return pwd_context.verify(plain_password, hashed_password)


# --------------------
# JWT config
# --------------------
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-secret-change-me")  # TODO: change in prod
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = 43200
PASSWORD_RESET_EXPIRE_MINUTES = int(os.getenv("PASSWORD_RESET_EXPIRE_MINUTES", "30"))

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def _create_token(
    subject: str,
    expires_delta: timedelta,
    extra_claims: Dict[str, Any] | None = None,
) -> str:
    to_encode: Dict[str, Any] = extra_claims.copy() if extra_claims else {}
    expire = datetime.now(timezone.utc) + expires_delta
    to_encode.update({"sub": subject, "exp": expire})
    return jwt.encode(to_encode, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def create_access_token(subject: str, extra_claims: Dict[str, Any] | None = None) -> str:
    return _create_token(
        subject=subject,
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
        extra_claims=extra_claims,
    )


def create_password_reset_token(user_id: str) -> str:
    return _create_token(
        subject=user_id,
        expires_delta=timedelta(minutes=PASSWORD_RESET_EXPIRE_MINUTES),
        extra_claims={"type": "password_reset"},
    )


def decode_token(token: str) -> Dict[str, Any]:
    return jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])


# --------------------
# get_current_user dependency
# --------------------
def get_current_user(
    db: Session = Depends(get_db),
    token: str = Depends(oauth2_scheme),
) -> User:
    cred_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = decode_token(token)
        user_id: str | None = payload.get("sub")
        if user_id is None:
            raise cred_exc
    except JWTError:
        raise cred_exc

    user = (
        db.query(User)
        .filter(User.id == user_id, User.deleted_at.is_(None))
        .first()
    )
    if not user or user.status != "active":
        raise cred_exc

    return user
