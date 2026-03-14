from datetime import UTC, datetime
from uuid import uuid4

from app.core.exceptions import InfraLedgerException
from app.db.mongodb import analysis_collection, projects_collection, users_collection
from app.models.project import ProjectCreateRequest, ProjectPatchRequest
from app.services.blockchain_service import BlockchainService


class ProjectService:
    def __init__(self) -> None:
        self.blockchain = BlockchainService()

    async def list_projects(self, page: int, limit: int, sort_by: str = "date", sort_order: str = "desc") -> tuple[list[dict], int]:
        skip = max(0, (page - 1) * limit)
        query: dict[str, object] = {}
        sort_map = {
            "date": "created_at",
            "budget": "total_budget_paise",
            "status": "status",
        }
        sort_field = sort_map.get(sort_by, "created_at")
        sort_direction = 1 if sort_order == "asc" else -1

        cursor = projects_collection().find(query).skip(skip).limit(limit).sort(sort_field, sort_direction)
        projects = await cursor.to_list(length=limit)
        total = await projects_collection().count_documents(query)
        return projects, total

    async def list_contractors(self) -> list[dict]:
        cursor = users_collection().find({"role": "contractor", "is_active": True}).sort("updated_at", -1)
        contractors = await cursor.to_list(length=500)
        return [
            {
                "firebase_uid": item.get("firebase_uid"),
                "email": item.get("email"),
                "display_name": item.get("display_name"),
                "organization": item.get("organization"),
            }
            for item in contractors
            if item.get("firebase_uid")
        ]

    async def get_project(self, project_id: str) -> dict | None:
        project = await projects_collection().find_one({"project_id": project_id})
        if not project:
            return None
        latest_analysis = None
        try:
            latest_analysis = await analysis_collection().find_one({"project_id": project_id}, sort=[("analyzed_at", -1)])
        except RuntimeError:
            latest_analysis = None
        if latest_analysis is None and project.get("last_analyzed_at"):
            latest_analysis = {
                "project_id": project_id,
                "risk_score": project.get("risk_score"),
                "risk_level": project.get("risk_level"),
                "analyzed_at": project.get("last_analyzed_at"),
            }
        project["latest_analysis"] = latest_analysis
        return project

    async def create_project(self, payload: ProjectCreateRequest, government_id: str) -> dict:
        if payload.end_date <= payload.start_date:
            raise InfraLedgerException("End date must be after start date", code="INVALID_DATE_RANGE", status_code=400)

        now = datetime.now(UTC)
        if payload.start_date < now.replace(hour=0, minute=0, second=0, microsecond=0):
            raise InfraLedgerException("Start date cannot be in the past", code="INVALID_START_DATE", status_code=400)

        duplicate = await projects_collection().find_one(
            {
                "name": {"$regex": f"^{payload.name}$", "$options": "i"},
                "location": {"$regex": f"^{payload.location}$", "$options": "i"},
                "status": {"$in": ["active", "flagged"]},
            }
        )
        if duplicate:
            raise InfraLedgerException(
                "A similar active project already exists in this location",
                code="DUPLICATE_PROJECT",
                status_code=409,
            )

        tx_hash, blockchain_project_id = await self.blockchain.create_project(
            name=payload.name,
            budget_paise=payload.total_budget_paise,
            contractor_wallet="0x0000000000000000000000000000000000000000",
        )
        doc = {
            "project_id": str(uuid4()),
            "name": payload.name,
            "description": payload.description,
            "location": payload.location,
            "total_budget_paise": payload.total_budget_paise,
            "funds_released_paise": 0,
            "completion_percentage": 0,
            "status": "active",
            "contractor_id": payload.contractor_id,
            "government_id": government_id,
            "start_date": payload.start_date,
            "end_date": payload.end_date,
            "blockchain_tx_hash": tx_hash,
            "blockchain_project_id": blockchain_project_id,
            "proof_count": 0,
            "risk_score": None,
            "risk_level": None,
            "last_analyzed_at": None,
            "created_at": now,
            "updated_at": now,
        }
        await projects_collection().insert_one(doc)
        return doc

    async def patch_project(self, project_id: str, payload: ProjectPatchRequest) -> dict | None:
        project = await self.get_project(project_id)
        if not project:
            return None

        if project.get("funds_released_paise", 0) > 0 and any(
            field in payload.model_dump(exclude_none=True) for field in ["name", "location", "end_date"]
        ):
            raise InfraLedgerException(
                "Project metadata can only be edited before first fund release",
                code="PROJECT_LOCKED",
                status_code=400,
            )

        updates = payload.model_dump(exclude_none=True)
        if not updates:
            return project

        end_date = updates.get("end_date")
        if end_date and end_date <= project["start_date"]:
            raise InfraLedgerException("End date must be after start date", code="INVALID_DATE_RANGE", status_code=400)

        updates["updated_at"] = datetime.now(UTC)
        await projects_collection().update_one({"project_id": project_id}, {"$set": updates})
        return await self.get_project(project_id)
