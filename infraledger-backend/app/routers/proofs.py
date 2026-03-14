from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.dependencies import require_role
from app.db.mongodb import serialize_mongo
from app.models.common import SuccessResponse
from app.models.user import UserContext
from app.services.proof_service import ProofService

router = APIRouter(prefix="/projects", tags=["proofs"])
service = ProofService()


@router.post("/{project_id}/proofs", response_model=SuccessResponse)
async def upload_proof(
    project_id: str,
    description: str = Form(...),
    files: list[UploadFile] = File(default=[]),
    file: UploadFile | None = File(default=None),
    user: UserContext = Depends(require_role("contractor")),
) -> SuccessResponse:
    selected_files = list(files)
    if file is not None:
        selected_files.append(file)

    uploaded = await service.upload_proofs(
        project_id=project_id,
        uploader_id=user.uid,
        uploads=selected_files,
        description=description,
    )
    return SuccessResponse(data=serialize_mongo(uploaded), message="Work proof uploaded successfully")


@router.get("/{project_id}/proofs", response_model=SuccessResponse)
async def list_proofs(project_id: str) -> SuccessResponse:
    data = await service.list_proofs(project_id)
    return SuccessResponse(data=serialize_mongo(data))
