from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


UserRole = Literal["government", "contractor", "citizen"]


class UserInDB(BaseModel):
    model_config = ConfigDict(extra="ignore")

    firebase_uid: str
    email: EmailStr
    role: UserRole
    display_name: str | None = None
    organization: str | None = None
    is_active: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None


class UserContext(BaseModel):
    uid: str
    role: UserRole
    email: EmailStr


class UserRegisterRequest(BaseModel):
    role: UserRole = "citizen"
    display_name: str | None = Field(default=None, max_length=120)
    organization: str | None = Field(default=None, max_length=160)


class UserRegisterResponse(BaseModel):
    uid: str
    role: UserRole
    email: EmailStr
    display_name: str | None = None
    organization: str | None = None
