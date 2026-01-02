# schemas.py
from pydantic import BaseModel, EmailStr, constr


# ---------- User base / output ----------

class UserBase(BaseModel):
    email: EmailStr
    full_name: str | None = None


class UserCreate(UserBase):
    # Min length 8 just as a reasonable default
    password: constr(min_length=8)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(UserBase):
    id: str
    role: str
    status: str
    current_plan: str | None = None

    class Config:
        from_attributes = True  # Pydantic v2 (replaces orm_mode = True)


# ---------- Tokens ----------

class TokenPair(BaseModel):
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"
    user: UserOut


# ---------- Password reset ----------

class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: constr(min_length=8)
