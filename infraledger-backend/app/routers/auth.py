from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException

from app.db.mongodb import upsert_user_profile
from app.dependencies import decode_firebase_bearer_token, get_current_user
from app.models.common import SuccessResponse
from app.models.user import UserContext, UserRegisterRequest, UserRegisterResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=SuccessResponse)
async def register_user(
    payload: UserRegisterRequest,
    decoded: dict = Depends(decode_firebase_bearer_token),
) -> SuccessResponse:
    email = decoded.get("email")
    uid = decoded.get("uid")
    if not email or not uid:
        raise HTTPException(status_code=401, detail="Invalid Firebase token claims")

    user = await upsert_user_profile(
        firebase_uid=str(uid),
        email=str(email),
        role=payload.role,
        display_name=payload.display_name,
        organization=payload.organization,
        now=datetime.now(UTC),
    )

    response_data = UserRegisterResponse(
        uid=user["firebase_uid"],
        role=user["role"],
        email=user["email"],
        display_name=user.get("display_name"),
        organization=user.get("organization"),
    ).model_dump()
    return SuccessResponse(data=response_data, message="User registered successfully")


@router.post("/verify", response_model=SuccessResponse)
async def verify_token(user: UserContext = Depends(get_current_user)) -> SuccessResponse:
    return SuccessResponse(data=user.model_dump(), message="Token verified")
