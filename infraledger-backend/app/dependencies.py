import json
from functools import lru_cache
from typing import Annotated, Callable

import firebase_admin
from fastapi import Depends, Header, HTTPException
from firebase_admin import auth, credentials

from app.config import get_settings
from app.db.mongodb import get_user_by_firebase_uid
from app.models.user import UserContext


@lru_cache(maxsize=1)
def _init_firebase() -> bool:
    if firebase_admin._apps:
        return True

    settings = get_settings()
    if not settings.firebase_service_account_json:
        return False

    try:
        service_account_dict = json.loads(settings.firebase_service_account_json)
        cred = credentials.Certificate(service_account_dict)
        firebase_admin.initialize_app(cred)
        return True
    except Exception:
        return False


async def get_current_user(authorization: Annotated[str | None, Header()] = None) -> UserContext:
    decoded = await decode_firebase_bearer_token(authorization)
    firebase_uid = decoded["uid"]

    user = await get_user_by_firebase_uid(firebase_uid)
    if not user:
        raise HTTPException(status_code=401, detail="User not found or inactive")

    return UserContext(uid=user["firebase_uid"], role=user["role"], email=user["email"])


async def decode_firebase_bearer_token(authorization: Annotated[str | None, Header()] = None) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization header")

    token = authorization.replace("Bearer ", "", 1)

    if not _init_firebase():
        raise HTTPException(status_code=503, detail="Authentication provider is not configured")

    try:
        decoded = auth.verify_id_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    return decoded


def require_role(role: str) -> Callable:
    async def role_checker(user: UserContext = Depends(get_current_user)) -> UserContext:
        if user.role != role:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    return role_checker
