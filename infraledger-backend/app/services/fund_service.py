from datetime import UTC, datetime

from app.core.exceptions import InfraLedgerException
from app.db.mongodb import projects_collection, transactions_collection
from app.models.transaction import FundReleaseRequest
from app.services.blockchain_service import BlockchainService


class FundService:
    def __init__(self) -> None:
        self.blockchain = BlockchainService()

    async def release_funds(self, project_id: str, payload: FundReleaseRequest, released_by: str) -> dict:
        project = await projects_collection().find_one({"project_id": project_id})
        if not project:
            raise InfraLedgerException("Project not found", code="PROJECT_NOT_FOUND", status_code=404)

        if project.get("status") in {"completed", "archived"}:
            raise InfraLedgerException(
                "Funds cannot be released for completed or archived projects",
                code="PROJECT_NOT_ACTIVE",
                status_code=400,
            )

        if payload.amount_paise <= 0:
            raise InfraLedgerException("Amount must be greater than zero", code="INVALID_AMOUNT", status_code=400)

        remaining = project["total_budget_paise"] - project["funds_released_paise"]
        if payload.amount_paise > remaining:
            raise InfraLedgerException(
                f"Insufficient budget. Remaining: {remaining}",
                code="INSUFFICIENT_BUDGET",
                status_code=400,
            )

        tx_hash = await self.blockchain.release_funds(project["blockchain_project_id"], payload.amount_paise)
        now = datetime.now(UTC)
        transaction_doc = {
            "project_id": project_id,
            "amount_paise": payload.amount_paise,
            "purpose": payload.purpose,
            "released_by": released_by,
            "release_date": payload.release_date or now,
            "blockchain_tx_hash": tx_hash,
            "block_number": None,
            "status": "confirmed",
            "created_at": now,
        }
        await transactions_collection().insert_one(transaction_doc)
        await projects_collection().update_one(
            {"project_id": project_id},
            {
                "$inc": {"funds_released_paise": payload.amount_paise},
                "$set": {"updated_at": now},
            },
        )
        return transaction_doc

    async def list_transactions(self, project_id: str) -> list[dict]:
        cursor = transactions_collection().find({"project_id": project_id}).sort("created_at", -1)
        return await cursor.to_list(length=200)
