from fastapi import APIRouter, Depends, HTTPException, Query

from app.dependencies import require_role
from app.db.mongodb import serialize_mongo
from app.models.common import SuccessResponse
from app.models.project import ProjectCreateRequest, ProjectPatchRequest
from app.models.user import UserContext
from app.services.project_service import ProjectService

router = APIRouter(prefix="/projects", tags=["projects"])
service = ProjectService()


def _sanitize_public_project(project: dict) -> dict:
    cleaned = dict(project)
    cleaned.pop("_id", None)
    cleaned.pop("government_id", None)
    return cleaned


@router.get("", response_model=SuccessResponse)
async def list_projects(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    sort_by: str = Query(default="date", pattern="^(date|budget|status)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
):
    items, total = await service.list_projects(page=page, limit=limit, sort_by=sort_by, sort_order=sort_order)
    items = [_sanitize_public_project(item) for item in serialize_mongo(items)]
    return SuccessResponse(
        data={
            "data": items,
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "has_next": (page * limit) < total,
            },
        }
    )


@router.get("/contractors", response_model=SuccessResponse)
async def list_contractors(_: UserContext = Depends(require_role("government"))) -> SuccessResponse:
    contractors = await service.list_contractors()
    return SuccessResponse(data=serialize_mongo(contractors))


@router.post("", response_model=SuccessResponse)
async def create_project(
    payload: ProjectCreateRequest,
    user: UserContext = Depends(require_role("government")),
) -> SuccessResponse:
    project = await service.create_project(payload, government_id=user.uid)
    return SuccessResponse(data=serialize_mongo(project), message="Project created successfully")


@router.get("/{project_id}", response_model=SuccessResponse)
async def get_project(project_id: str) -> SuccessResponse:
    project = await service.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return SuccessResponse(data=_sanitize_public_project(serialize_mongo(project)))


@router.patch("/{project_id}", response_model=SuccessResponse)
async def patch_project(
    project_id: str,
    payload: ProjectPatchRequest,
    _: UserContext = Depends(require_role("government")),
) -> SuccessResponse:
    project = await service.patch_project(project_id, payload)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return SuccessResponse(data=serialize_mongo(project), message="Project updated")
