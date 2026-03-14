from fastapi import APIRouter, Depends, HTTPException

from app.dependencies import require_role
from app.db.mongodb import serialize_mongo
from app.models.analysis import AnalysisReviewRequest
from app.models.common import SuccessResponse
from app.models.user import UserContext
from app.services.ai_service import AIService

router = APIRouter(prefix="", tags=["analytics"])
service = AIService()


@router.post("/projects/{project_id}/analyze", response_model=SuccessResponse)
async def analyze_project(
    project_id: str,
    _: UserContext = Depends(require_role("government")),
) -> SuccessResponse:
    result = await service.analyze_project(project_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return SuccessResponse(data=serialize_mongo(result), message="Analysis completed")


@router.get("/analytics/dashboard", response_model=SuccessResponse)
async def dashboard_metrics() -> SuccessResponse:
    return SuccessResponse(data=await service.get_dashboard_metrics())


@router.get("/projects/{project_id}/risk-trend", response_model=SuccessResponse)
async def risk_trend(project_id: str) -> SuccessResponse:
    return SuccessResponse(data=await service.get_risk_trend(project_id=project_id, limit=10))


@router.patch("/projects/{project_id}/analysis/review", response_model=SuccessResponse)
async def review_analysis(
    project_id: str,
    payload: AnalysisReviewRequest,
    user: UserContext = Depends(require_role("government")),
) -> SuccessResponse:
    result = await service.review_analysis(project_id=project_id, reviewer_uid=user.uid, note=payload.review_note)
    if result is None:
        raise HTTPException(status_code=404, detail="Analysis not found for project")
    return SuccessResponse(data=serialize_mongo(result), message="Analysis review saved")
