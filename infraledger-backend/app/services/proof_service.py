from datetime import UTC, datetime
import asyncio
import hashlib

import httpx
from fastapi import UploadFile
from app.config import get_settings
from app.core.exceptions import IPFSError, InfraLedgerException
from app.db.mongodb import projects_collection, proofs_collection
from app.services.blockchain_service import BlockchainService


class ProofService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.blockchain = BlockchainService()

    async def _mock_upload_to_ipfs(self, file_name: str, content: bytes) -> tuple[str, str]:
        digest = hashlib.sha1(content).hexdigest()[:12]
        safe_name = file_name.lower().replace(" ", "-")
        cid = f"demo-{safe_name}-{digest}-cid"
        return cid, f"{self.settings.pinata_gateway_url.rstrip('/')}/{cid}"

    async def _upload_to_ipfs(self, file_name: str, content: bytes) -> tuple[str, str]:
        if not self.settings.pinata_enabled:
            return await self._mock_upload_to_ipfs(file_name=file_name, content=content)

        if not self.settings.pinata_api_key or not self.settings.pinata_secret_api_key:
            raise IPFSError("Pinata credentials are missing")

        headers = {
            "pinata_api_key": self.settings.pinata_api_key,
            "pinata_secret_api_key": self.settings.pinata_secret_api_key,
        }
        files = {"file": (file_name, content)}

        last_error: Exception | None = None
        for attempt in range(1, 4):
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    response = await client.post(
                        "https://api.pinata.cloud/pinning/pinFileToIPFS",
                        headers=headers,
                        files=files,
                    )
                response.raise_for_status()
                payload = response.json()
                cid = payload.get("IpfsHash")
                if not cid:
                    raise IPFSError("Pinata response missing IpfsHash")
                return cid, f"{self.settings.pinata_gateway_url.rstrip('/')}/{cid}"
            except Exception as exc:
                last_error = exc
                if attempt < 3:
                    await asyncio.sleep(5)

        raise IPFSError(f"Pinata upload failed after retries: {last_error}")

    async def upload_proof(
        self,
        project_id: str,
        uploader_id: str,
        file_name: str,
        file_content: bytes,
        file_size: int,
        file_type: str,
        description: str,
    ) -> dict:
        project = await self._validate_project_access(project_id=project_id, uploader_id=uploader_id)
        safe_description = self._validate_description(description)
        self._validate_file(file_type=file_type, file_size=file_size)

        ipfs_hash, ipfs_url = await self._upload_to_ipfs(file_name=file_name, content=file_content)
        tx_hash = ""
        blockchain_status = "pending"
        blockchain_error = ""
        try:
            tx_hash = await asyncio.wait_for(
                self.blockchain.add_proof(project["blockchain_project_id"], ipfs_hash),
                timeout=30,
            )
            blockchain_status = "confirmed"
        except Exception as exc:
            blockchain_error = str(exc)[:300]
        now = datetime.now(UTC)

        doc = {
            "project_id": project_id,
            "ipfs_hash": ipfs_hash,
            "ipfs_url": ipfs_url,
            "file_name": file_name,
            "file_size": file_size,
            "file_type": file_type,
            "description": safe_description,
            "uploader_id": uploader_id,
            "blockchain_tx_hash": tx_hash,
            "blockchain_status": blockchain_status,
            "blockchain_error": blockchain_error,
            "created_at": now,
        }
        await proofs_collection().insert_one(doc)
        await projects_collection().update_one(
            {"project_id": project_id},
            {"$inc": {"proof_count": 1}, "$set": {"updated_at": now}},
        )
        return doc

    async def upload_proofs(
        self,
        project_id: str,
        uploader_id: str,
        uploads: list[UploadFile],
        description: str,
    ) -> list[dict]:
        if not uploads:
            raise InfraLedgerException("At least one file is required", code="FILES_REQUIRED", status_code=400)

        project = await self._validate_project_access(project_id=project_id, uploader_id=uploader_id)
        safe_description = self._validate_description(description)

        inserted: list[dict] = []
        for upload in uploads:
            content = await upload.read()
            safe_file_name = upload.filename or "upload.bin"
            file_type = upload.content_type or "application/octet-stream"
            file_size = len(content)
            self._validate_file(file_type=file_type, file_size=file_size)

            ipfs_hash, ipfs_url = await self._upload_to_ipfs(file_name=safe_file_name, content=content)
            tx_hash = ""
            blockchain_status = "pending"
            blockchain_error = ""
            try:
                tx_hash = await asyncio.wait_for(
                    self.blockchain.add_proof(project["blockchain_project_id"], ipfs_hash),
                    timeout=30,
                )
                blockchain_status = "confirmed"
            except Exception as exc:
                blockchain_error = str(exc)[:300]
            now = datetime.now(UTC)

            doc = {
                "project_id": project_id,
                "ipfs_hash": ipfs_hash,
                "ipfs_url": ipfs_url,
                "file_name": safe_file_name,
                "file_size": file_size,
                "file_type": file_type,
                "description": safe_description,
                "uploader_id": uploader_id,
                "blockchain_tx_hash": tx_hash,
                "blockchain_status": blockchain_status,
                "blockchain_error": blockchain_error,
                "created_at": now,
            }
            await proofs_collection().insert_one(doc)
            inserted.append(doc)

        await projects_collection().update_one(
            {"project_id": project_id},
            {"$inc": {"proof_count": len(inserted)}, "$set": {"updated_at": datetime.now(UTC)}},
        )
        return inserted

    async def _validate_project_access(self, project_id: str, uploader_id: str) -> dict:
        project = await projects_collection().find_one({"project_id": project_id})
        if not project:
            raise InfraLedgerException("Project not found", code="PROJECT_NOT_FOUND", status_code=404)

        if project.get("contractor_id") != uploader_id:
            raise InfraLedgerException(
                "You are not assigned to this project",
                code="NOT_ASSIGNED_CONTRACTOR",
                status_code=403,
            )
        return project

    def _validate_description(self, description: str) -> str:
        text = (description or "").strip()
        if not text:
            raise InfraLedgerException("Description is required", code="DESCRIPTION_REQUIRED", status_code=400)
        if len(text) > 500:
            raise InfraLedgerException("Description must be <= 500 characters", code="DESCRIPTION_TOO_LONG", status_code=400)
        return text

    def _validate_file(self, file_type: str, file_size: int) -> None:
        allowed_types = {
            "image/jpeg",
            "image/png",
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }
        if file_type not in allowed_types:
            raise InfraLedgerException("Unsupported file type", code="UNSUPPORTED_FILE_TYPE", status_code=400)

        max_bytes = self.settings.max_upload_size_mb * 1024 * 1024
        if file_size > max_bytes:
            raise InfraLedgerException(
                f"File exceeds {self.settings.max_upload_size_mb}MB limit",
                code="FILE_TOO_LARGE",
                status_code=400,
            )

    async def list_proofs(self, project_id: str) -> list[dict]:
        cursor = proofs_collection().find({"project_id": project_id}).sort("created_at", -1)
        return await cursor.to_list(length=200)
