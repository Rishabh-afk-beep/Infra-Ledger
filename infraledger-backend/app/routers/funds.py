from fastapi import APIRouter, Depends

from app.dependencies import require_role
from app.db.mongodb import serialize_mongo
from app.models.common import SuccessResponse
from app.models.transaction import FundReleaseRequest
from app.models.user import UserContext
from app.services.fund_service import FundService

router = APIRouter(prefix="/projects", tags=["funds"])
service = FundService()


@router.post("/{project_id}/funds", response_model=SuccessResponse)
async def release_funds(
    project_id: str,
    payload: FundReleaseRequest,
    user: UserContext = Depends(require_role("government")),
) -> SuccessResponse:
    transaction = await service.release_funds(project_id=project_id, payload=payload, released_by=user.uid)
    return SuccessResponse(data=serialize_mongo(transaction), message="Funds released successfully")


@router.get("/{project_id}/transactions", response_model=SuccessResponse)
async def list_transactions(project_id: str) -> SuccessResponse:
    data = await service.list_transactions(project_id)
    return SuccessResponse(data=serialize_mongo(data))
