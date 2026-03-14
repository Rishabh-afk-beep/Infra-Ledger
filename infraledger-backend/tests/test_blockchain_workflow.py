from __future__ import annotations

import asyncio
import base64
import json
import os
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from app.config import get_settings
from app.db.mongodb import get_db
from app.routers import proofs as proofs_router

try:
    from web3 import Web3
except Exception:  # pragma: no cover
    Web3 = None


pytestmark = pytest.mark.asyncio(loop_scope="module")


def _error_text(payload: dict[str, Any]) -> str:
    return str(payload.get("error") or payload.get("detail") or payload.get("message") or "")


def _assert_uuid(value: str) -> None:
    parsed = uuid.UUID(value)
    assert str(parsed) == value


def _assert_tx_hash(tx_hash: str) -> None:
    assert tx_hash.startswith("0x")
    assert len(tx_hash) == 66


def _jpeg_bytes() -> bytes:
    encoded = (
        b"/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxAQEBUQEA8QDw8QEA8QEA8QEA8QFREWFhUR"
        b"FRUYHSggGBolGxUVITEhJSkrLi4uFx8zODMtNygtLisBCgoKDg0OGhAQGy0lHyUtLS0tLS0tLS0t"
        b"LS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAQMBIgACEQEDEQH/"
        b"xAAcAAABBQEBAQAAAAAAAAAAAAAFAAMEBgcCCAH/xABAEAACAQIDBQUEBQQIBwAAAAABAgADEQQS"
        b"ITEFQVEGEyJhcYGRBzKhsSNSwdHwFSRCcoKS0hUWQ3Oy8RYkY3ODk6Oz/8QAGQEAAwEBAQAAAAAAAA"
        b"AAAAAAAAECAwQF/8QAJxEAAwEAAQQCAQQDAAAAAAAAAAECAxESITEEQVEiYXETMoGxQpH/2gAMAwEA"
        b"AhEDEQA/APfREQBERAEREAREQBERAEREAREQBERAEREAREQH/2Q=="
    )
    return base64.b64decode(encoded)


def _minimal_pdf_bytes() -> bytes:
    return (
        b"%PDF-1.4\n"
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\n"
        b"trailer\n<< /Root 1 0 R >>\n%%EOF"
    )


def _workflow_settings() -> dict[str, Any]:
    settings = get_settings()
    return {
        "blockchain_enabled": bool(settings.blockchain_enabled),
        "pinata_enabled": bool(settings.pinata_enabled),
        "pinata_gateway_url": settings.pinata_gateway_url.rstrip("/"),
        "rpc_url": settings.polygon_amoy_rpc_url,
        "contract_address": settings.contract_address,
        "contract_abi_json": settings.contract_abi_json,
    }


def _build_web3_contract() -> tuple[Any, Any] | tuple[None, None]:
    if Web3 is None:
        return None, None

    cfg = _workflow_settings()
    if not cfg["blockchain_enabled"]:
        return None, None

    rpc = cfg["rpc_url"]
    address = cfg["contract_address"]
    abi_json = cfg["contract_abi_json"]
    if not rpc or not address or not abi_json:
        return None, None

    web3 = Web3(Web3.HTTPProvider(rpc))
    if not web3.is_connected():
        return None, None

    contract = web3.eth.contract(address=Web3.to_checksum_address(address), abi=json.loads(abi_json))
    return web3, contract


def _extract_chain_project(contract: Any, blockchain_project_id: int) -> Any | None:
    try:
        if hasattr(contract.functions, "getProject"):
            return contract.functions.getProject(blockchain_project_id).call()
        if hasattr(contract.functions, "projects"):
            return contract.functions.projects(blockchain_project_id).call()
    except Exception:
        return None
    return None


async def _create_project(
    client,
    auth_header: dict[str, str],
    contractor_uid: str,
    name: str,
    budget: int = 50000000,
    location: str | None = None,
) -> dict[str, Any]:
    resolved_location = location or f"Yelahanka, Karnataka - {uuid.uuid4().hex[:10]}"
    payload = {
        "name": name,
        "description": "Test project for QA",
        "location": resolved_location,
        "total_budget_paise": budget,
        "contractor_id": contractor_uid,
        "start_date": "2026-03-14T00:00:00+00:00",
        "end_date": "2026-12-31T00:00:00+00:00",
    }
    response = await client.post("/api/v1/projects", headers=auth_header, json=payload)
    assert response.status_code in {200, 201}, response.text
    return response.json()["data"]


async def _release_funds(client, auth_header: dict[str, str], project_id: str, amount: int, purpose: str) -> dict[str, Any]:
    payload = {
        "amount_paise": amount,
        "purpose": purpose,
        "release_date": "2026-03-14T00:00:00+00:00",
    }
    response = await client.post(f"/api/v1/projects/{project_id}/funds", headers=auth_header, json=payload)
    assert response.status_code == 200, response.text
    return response.json()["data"]


async def _upload_proof(
    client,
    auth_header: dict[str, str],
    project_id: str,
    *,
    file_name: str,
    content: bytes,
    content_type: str,
    description: str,
) -> dict[str, Any]:
    response = await client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers=auth_header,
        files={"file": (file_name, content, content_type)},
        data={"description": description},
    )
    assert response.status_code in {200, 201}, response.text
    data = response.json()["data"]
    assert isinstance(data, list) and len(data) == 1
    return data[0]


async def _analyze(client, auth_header: dict[str, str], project_id: str) -> dict[str, Any]:
    response = await client.post(f"/api/v1/projects/{project_id}/analyze", headers=auth_header)
    assert response.status_code == 200, response.text
    return response.json()["data"]


async def test_government_login(workflow_client, workflow_context):
    response = await workflow_client.post("/api/v1/auth/verify", headers=workflow_context["gov_header"])
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["role"] == "government"
    assert (data.get("firebase_uid") or data.get("uid"))
    assert data["email"] == "test_gov@infraledger.io"


async def test_contractor_login(workflow_client, workflow_context):
    response = await workflow_client.post("/api/v1/auth/verify", headers=workflow_context["contractor_header"])
    assert response.status_code == 200
    assert response.json()["data"]["role"] == "contractor"


async def test_invalid_token(workflow_client):
    response = await workflow_client.post(
        "/api/v1/auth/verify",
        headers={"Authorization": "Bearer INVALID_TOKEN"},
    )
    assert response.status_code == 401


async def test_citizen_public_access(workflow_client):
    response = await workflow_client.get("/api/v1/projects")
    assert response.status_code == 200
    data = response.json()["data"]
    assert isinstance(data.get("data"), list)


async def test_contractor_cannot_create_project(workflow_client, workflow_context):
    payload = {
        "name": "TEST - Contractor Forbidden",
        "description": "Should fail",
        "location": "Karnataka",
        "total_budget_paise": 1000000,
        "contractor_id": workflow_context["contractor_uid"],
        "start_date": "2026-03-14T00:00:00+00:00",
        "end_date": "2026-04-14T00:00:00+00:00",
    }
    response = await workflow_client.post(
        "/api/v1/projects",
        headers=workflow_context["contractor_header"],
        json=payload,
    )
    assert response.status_code == 403
    body = response.json()
    assert "error" in body or "detail" in body


async def test_create_project(workflow_client, workflow_context):
    created = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - NH44 Bypass Road",
        budget=50000000,
        location="Yelahanka, Karnataka",
    )
    workflow_context["created_project_ids"].add(created["project_id"])

    assert created["project_id"]
    _assert_uuid(created["project_id"])
    _assert_tx_hash(created["blockchain_tx_hash"])
    assert int(created["blockchain_project_id"]) > 0

    mongo_doc = await get_db().projects.find_one({"project_id": created["project_id"]})
    assert mongo_doc is not None
    assert mongo_doc["blockchain_tx_hash"] == created["blockchain_tx_hash"]
    assert int(mongo_doc["blockchain_project_id"]) == int(created["blockchain_project_id"])
    assert mongo_doc["status"] == "active"

    web3, contract = _build_web3_contract()
    if web3 and contract:
        receipt = await asyncio.to_thread(web3.eth.get_transaction_receipt, created["blockchain_tx_hash"])
        assert int(receipt.status) == 1
        assert receipt.blockNumber is not None

        project_chain = await asyncio.to_thread(_extract_chain_project, contract, int(created["blockchain_project_id"]))
        if project_chain is not None:
            values = [str(x) for x in (project_chain if isinstance(project_chain, (list, tuple)) else [project_chain])]
            assert any("NH44 Bypass Road" in v for v in values)
            assert any(str(50000000) in v for v in values)


async def test_duplicate_project_name_warning(workflow_client, workflow_context):
    duplicate_name = f"TEST - Duplicate Name {uuid.uuid4().hex[:8]}"
    duplicate_location = f"Yelahanka, Karnataka - DUP-{uuid.uuid4().hex[:6]}"

    first = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        duplicate_name,
        budget=50000000,
        location=duplicate_location,
    )
    workflow_context["created_project_ids"].add(first["project_id"])

    payload = {
        "name": duplicate_name,
        "description": "Test project for QA",
        "location": duplicate_location,
        "total_budget_paise": 50000000,
        "contractor_id": workflow_context["contractor_uid"],
        "start_date": "2026-03-14T00:00:00+00:00",
        "end_date": "2026-12-31T00:00:00+00:00",
    }
    response = await workflow_client.post("/api/v1/projects", headers=workflow_context["gov_header"], json=payload)
    assert response.status_code in {200, 201, 409}
    if response.status_code == 409:
        assert "already exists" in _error_text(response.json()).lower()


async def test_negative_budget_rejected(workflow_client, workflow_context):
    payload = {
        "name": "TEST - Negative Budget",
        "description": "Invalid",
        "location": "Yelahanka",
        "total_budget_paise": -1000,
        "contractor_id": workflow_context["contractor_uid"],
        "start_date": "2026-03-14T00:00:00+00:00",
        "end_date": "2026-12-31T00:00:00+00:00",
    }
    response = await workflow_client.post("/api/v1/projects", headers=workflow_context["gov_header"], json=payload)
    assert response.status_code == 422


async def test_release_funds(workflow_client, workflow_context):
    created = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Funds Release Road",
        budget=50000000,
    )
    workflow_context["created_project_ids"].add(created["project_id"])

    released = await _release_funds(
        workflow_client,
        workflow_context["gov_header"],
        created["project_id"],
        amount=1000000,
        purpose="Foundation work completed - QA test",
    )

    _assert_tx_hash(released["blockchain_tx_hash"])
    assert released.get("transaction_id") or released.get("_id") or released["blockchain_tx_hash"]

    project_doc = await get_db().projects.find_one({"project_id": created["project_id"]})
    assert project_doc is not None
    assert int(project_doc["funds_released_paise"]) == 1000000
    assert int(project_doc["total_budget_paise"]) - int(project_doc["funds_released_paise"]) == 49000000

    tx_doc = await get_db().transactions.find_one({"blockchain_tx_hash": released["blockchain_tx_hash"]})
    assert tx_doc is not None
    assert int(tx_doc["amount_paise"]) == 1000000
    assert tx_doc["purpose"] == "Foundation work completed - QA test"
    assert tx_doc["status"] in {"pending", "confirmed"}
    assert tx_doc["project_id"] == created["project_id"]

    web3, contract = _build_web3_contract()
    if web3 and contract:
        receipt = await asyncio.to_thread(web3.eth.get_transaction_receipt, released["blockchain_tx_hash"])
        assert int(receipt.status) == 1
        if hasattr(contract.events, "FundsReleased"):
            events = contract.events.FundsReleased().process_receipt(receipt)
            assert len(events) >= 1
            assert int(events[-1]["args"]["projectId"]) == int(created["blockchain_project_id"])
            assert int(events[-1]["args"]["amount"]) == 1000000


async def test_release_exceeds_budget(workflow_client, workflow_context):
    created = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Exceed Budget",
        budget=50000000,
    )
    workflow_context["created_project_ids"].add(created["project_id"])

    before = await get_db().projects.find_one({"project_id": created["project_id"]})
    before_funds = int(before["funds_released_paise"]) if before else 0

    response = await workflow_client.post(
        f"/api/v1/projects/{created['project_id']}/funds",
        headers=workflow_context["gov_header"],
        json={
            "amount_paise": 999999999999,
            "purpose": "Should fail",
            "release_date": "2026-03-14T00:00:00+00:00",
        },
    )
    assert response.status_code == 400
    assert "insufficient budget" in _error_text(response.json()).lower()

    tx_count = await get_db().transactions.count_documents({"project_id": created["project_id"]})
    assert tx_count == 0

    after = await get_db().projects.find_one({"project_id": created["project_id"]})
    assert after is not None
    assert int(after["funds_released_paise"]) == before_funds


async def test_zero_amount_rejected(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Zero Amount",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    response = await workflow_client.post(
        f"/api/v1/projects/{project['project_id']}/funds",
        headers=workflow_context["gov_header"],
        json={"amount_paise": 0, "purpose": "Invalid", "release_date": "2026-03-14T00:00:00+00:00"},
    )
    assert response.status_code == 422


async def test_contractor_cannot_release_funds(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Contractor Cannot Release",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    response = await workflow_client.post(
        f"/api/v1/projects/{project['project_id']}/funds",
        headers=workflow_context["contractor_header"],
        json={"amount_paise": 1000, "purpose": "Invalid", "release_date": "2026-03-14T00:00:00+00:00"},
    )
    assert response.status_code == 403


async def test_upload_image_proof(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Image Proof",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    uploaded = await _upload_proof(
        workflow_client,
        workflow_context["contractor_header"],
        project["project_id"],
        file_name="test_proof.jpg",
        content=_jpeg_bytes(),
        content_type="image/jpeg",
        description="QA test proof upload",
    )

    cid = uploaded["ipfs_hash"]
    assert cid.startswith("Qm") or cid.startswith("bafy") or cid.startswith("demo-")
    assert len(cid) > 20
    assert cid in uploaded["ipfs_url"]
    assert uploaded["blockchain_tx_hash"].startswith("0x")

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        gateway_response = await client.get(uploaded["ipfs_url"])
    assert gateway_response.status_code == 200
    assert len(gateway_response.content) > 0
    assert "image/jpeg" in gateway_response.headers.get("content-type", "")

    proof_doc = await get_db().proofs.find_one({"ipfs_hash": uploaded["ipfs_hash"], "project_id": project["project_id"]})
    assert proof_doc is not None
    assert proof_doc["file_name"] == "test_proof.jpg"
    assert proof_doc["uploader_id"] == workflow_context["contractor_uid"]

    project_doc = await get_db().projects.find_one({"project_id": project["project_id"]})
    assert project_doc is not None
    assert int(project_doc["proof_count"]) >= 1

    web3, contract = _build_web3_contract()
    if web3 and contract and len(uploaded["blockchain_tx_hash"]) == 66:
        receipt = await asyncio.to_thread(web3.eth.get_transaction_receipt, uploaded["blockchain_tx_hash"])
        assert int(receipt.status) == 1
        if hasattr(contract.events, "ProofAdded"):
            events = contract.events.ProofAdded().process_receipt(receipt)
            assert len(events) >= 1
            assert str(events[-1]["args"].get("ipfsHash")) == uploaded["ipfs_hash"]


async def test_upload_pdf_proof(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - PDF Proof",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    uploaded = await _upload_proof(
        workflow_client,
        workflow_context["contractor_header"],
        project["project_id"],
        file_name="test_proof.pdf",
        content=_minimal_pdf_bytes(),
        content_type="application/pdf",
        description="QA PDF proof",
    )
    assert uploaded["ipfs_hash"]
    assert uploaded["file_type"] == "application/pdf"


async def test_file_too_large_rejected(workflow_client, workflow_context, monkeypatch):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Too Large Proof",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    called = {"count": 0}

    async def _spy_upload(*_args, **_kwargs):
        called["count"] += 1
        return "QmShouldNotCall", "https://gateway.pinata.cloud/ipfs/QmShouldNotCall"

    monkeypatch.setattr(proofs_router.service, "_upload_to_ipfs", _spy_upload)

    response = await workflow_client.post(
        f"/api/v1/projects/{project['project_id']}/proofs",
        headers=workflow_context["contractor_header"],
        files={"file": ("big.bin", b"x" * (11 * 1024 * 1024), "application/pdf")},
        data={"description": "Too large"},
    )
    assert response.status_code == 400
    assert "10mb" in _error_text(response.json()).lower()
    assert called["count"] == 0


async def test_invalid_file_type_rejected(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Invalid File Type",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    response = await workflow_client.post(
        f"/api/v1/projects/{project['project_id']}/proofs",
        headers=workflow_context["contractor_header"],
        files={"file": ("malware.exe", b"MZ", "application/x-msdownload")},
        data={"description": "Should fail"},
    )
    assert response.status_code == 400
    assert "unsupported" in _error_text(response.json()).lower() or "only" in _error_text(response.json()).lower()


async def test_government_cannot_upload_proof(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Government Upload Forbidden",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    response = await workflow_client.post(
        f"/api/v1/projects/{project['project_id']}/proofs",
        headers=workflow_context["gov_header"],
        files={"file": ("test.jpg", _jpeg_bytes(), "image/jpeg")},
        data={"description": "Should fail"},
    )
    assert response.status_code == 403


async def test_contractor_cannot_upload_to_unassigned_project(workflow_client, workflow_context):
    unassigned = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["other_contractor_uid"],
        "TEST - Unassigned Contractor Upload",
    )
    workflow_context["created_project_ids"].add(unassigned["project_id"])

    response = await workflow_client.post(
        f"/api/v1/projects/{unassigned['project_id']}/proofs",
        headers=workflow_context["contractor_header"],
        files={"file": ("test.jpg", _jpeg_bytes(), "image/jpeg")},
        data={"description": "Should fail"},
    )
    assert response.status_code == 403
    assert "not assigned" in _error_text(response.json()).lower()


async def test_transaction_hash_is_unique(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Tx Hash Unique",
        budget=10000000,
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    tx1 = await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 1000000, "Milestone 1")
    tx2 = await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 2000000, "Milestone 2")

    assert tx1["blockchain_tx_hash"] != tx2["blockchain_tx_hash"]
    _assert_tx_hash(tx1["blockchain_tx_hash"])
    _assert_tx_hash(tx2["blockchain_tx_hash"])


async def test_ipfs_hash_is_unique_per_file(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Same File Same CID",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    content = _jpeg_bytes()
    p1 = await _upload_proof(
        workflow_client,
        workflow_context["contractor_header"],
        project["project_id"],
        file_name="same.jpg",
        content=content,
        content_type="image/jpeg",
        description="same 1",
    )
    p2 = await _upload_proof(
        workflow_client,
        workflow_context["contractor_header"],
        project["project_id"],
        file_name="same.jpg",
        content=content,
        content_type="image/jpeg",
        description="same 2",
    )

    assert p1["ipfs_hash"] == p2["ipfs_hash"]

    docs = await get_db().proofs.find({"project_id": project["project_id"], "ipfs_hash": p1["ipfs_hash"]}).to_list(length=10)
    assert len(docs) >= 2


async def test_project_budget_consistency(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Budget Consistency",
        budget=9000000,
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 1000000, "Part 1")
    await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 2000000, "Part 2")

    project_doc = await get_db().projects.find_one({"project_id": project["project_id"]})
    tx_docs = await get_db().transactions.find({"project_id": project["project_id"]}).to_list(length=100)
    total_tx = sum(int(item["amount_paise"]) for item in tx_docs)

    assert project_doc is not None
    assert total_tx == int(project_doc["funds_released_paise"])
    assert int(project_doc["funds_released_paise"]) <= int(project_doc["total_budget_paise"])


async def test_proof_count_consistency(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Proof Count Consistency",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    for idx in range(3):
        await _upload_proof(
            workflow_client,
            workflow_context["contractor_header"],
            project["project_id"],
            file_name=f"proof-{idx}.jpg",
            content=_jpeg_bytes(),
            content_type="image/jpeg",
            description=f"proof {idx}",
        )

    proof_count = await get_db().proofs.count_documents({"project_id": project["project_id"]})
    project_doc = await get_db().projects.find_one({"project_id": project["project_id"]})
    assert project_doc is not None
    assert proof_count == int(project_doc["proof_count"])


async def test_normal_project_not_flagged(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - AI Normal",
        budget=10000000,
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    await workflow_client.patch(
        f"/api/v1/projects/{project['project_id']}",
        headers=workflow_context["gov_header"],
        json={"completion_percentage": 35},
    )
    await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 3000000, "Normal release")
    for idx in range(5):
        await _upload_proof(
            workflow_client,
            workflow_context["contractor_header"],
            project["project_id"],
            file_name=f"normal-{idx}.jpg",
            content=_jpeg_bytes(),
            content_type="image/jpeg",
            description="normal",
        )

    analysis = await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])
    assert analysis["risk_level"] == "normal"
    assert float(analysis["risk_score"]) < 0.3


async def test_suspicious_project_flagged(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - AI Suspicious",
        budget=10000000,
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    await workflow_client.patch(
        f"/api/v1/projects/{project['project_id']}",
        headers=workflow_context["gov_header"],
        json={"completion_percentage": 10},
    )
    await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 8000000, "Suspicious release")

    analysis = await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])
    assert analysis["risk_level"] == "high"
    assert float(analysis["risk_score"]) > 0.6
    assert "fund" in str(analysis.get("explanation", "")).lower() or "rule" in str(analysis.get("explanation", "")).lower()
    rules = [r.upper() for r in analysis.get("triggered_rules", [])]
    assert rules
    assert "NO_PROOF_HIGH_SPEND" in rules


async def test_hard_rule_zero_proof(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - AI Hard Rule Zero Proof",
        budget=10000000,
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 6000000, "High spend no proof")
    analysis = await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])

    rules = [r.upper() for r in analysis.get("triggered_rules", [])]
    assert "NO_PROOF_HIGH_SPEND" in rules
    assert analysis["risk_level"] == "high"


async def test_hard_rule_rapid_release(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - AI Hard Rule Rapid Release",
        budget=10000000,
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    for idx in range(3):
        await _release_funds(
            workflow_client,
            workflow_context["gov_header"],
            project["project_id"],
            500000,
            f"Rapid release {idx}",
        )

    analysis = await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])
    rules = [r.upper() for r in analysis.get("triggered_rules", [])]
    assert "RAPID_RELEASE_LOW_PROGRESS" in rules


async def test_explanation_field_populated(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - AI Explanation",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    analysis = await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])
    explanation = str(analysis.get("explanation") or "")
    assert explanation.strip()
    assert "fraud" not in explanation.lower()
    assert "risk" in explanation.lower() or "suspicious" in explanation.lower() or "rule" in explanation.lower()


async def test_risk_trend_endpoint(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - AI Trend",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    for _ in range(3):
        await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])

    response = await workflow_client.get(f"/api/v1/projects/{project['project_id']}/risk-trend")
    assert response.status_code == 200
    trend = response.json()["data"]
    assert len(trend) >= 3

    dates = [item.get("analyzed_at") or item.get("date") for item in trend]
    assert dates == sorted(dates)
    for item in trend:
        assert "risk_score" in item
        assert "risk_level" in item
        assert ("analyzed_at" in item) or ("date" in item)


async def test_public_project_list(workflow_client):
    response = await workflow_client.get("/api/v1/projects")
    assert response.status_code == 200
    projects = response.json()["data"]["data"]
    assert isinstance(projects, list)
    if projects:
        first = projects[0]
        for field in ["project_id", "name", "location", "total_budget_paise", "funds_released_paise"]:
            assert field in first
        assert "_id" not in first
        assert "government_id" not in first


async def test_public_project_detail(workflow_client, workflow_context):
    project = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Public Detail",
    )
    workflow_context["created_project_ids"].add(project["project_id"])

    await _release_funds(workflow_client, workflow_context["gov_header"], project["project_id"], 100000, "Public detail tx")
    await _upload_proof(
        workflow_client,
        workflow_context["contractor_header"],
        project["project_id"],
        file_name="public.jpg",
        content=_jpeg_bytes(),
        content_type="image/jpeg",
        description="public proof",
    )
    await _analyze(workflow_client, workflow_context["gov_header"], project["project_id"])

    detail = await workflow_client.get(f"/api/v1/projects/{project['project_id']}")
    assert detail.status_code == 200
    data = detail.json()["data"]
    assert "latest_analysis" in data
    assert "blockchain_tx_hash" in data

    tx_resp = await workflow_client.get(f"/api/v1/projects/{project['project_id']}/transactions")
    proofs_resp = await workflow_client.get(f"/api/v1/projects/{project['project_id']}/proofs")
    assert tx_resp.status_code == 200
    assert proofs_resp.status_code == 200
    assert isinstance(tx_resp.json()["data"], list)
    assert isinstance(proofs_resp.json()["data"], list)


async def test_nonexistent_project(workflow_client):
    response = await workflow_client.get("/api/v1/projects/fake-id-000")
    assert response.status_code == 404
    assert _error_text(response.json())


async def test_full_pipeline(workflow_client, workflow_context):
    started = time.perf_counter()

    created = await _create_project(
        workflow_client,
        workflow_context["gov_header"],
        workflow_context["contractor_uid"],
        "TEST - Full Pipeline",
        budget=20000000,
    )
    workflow_context["created_project_ids"].add(created["project_id"])
    _assert_tx_hash(created["blockchain_tx_hash"])

    fund = await _release_funds(
        workflow_client,
        workflow_context["gov_header"],
        created["project_id"],
        amount=10000000,
        purpose="50 percent budget release",
    )
    _assert_tx_hash(fund["blockchain_tx_hash"])

    proof = await _upload_proof(
        workflow_client,
        workflow_context["contractor_header"],
        created["project_id"],
        file_name="pipeline.jpg",
        content=_jpeg_bytes(),
        content_type="image/jpeg",
        description="Pipeline proof",
    )
    assert proof["ipfs_hash"]
    assert proof["blockchain_tx_hash"].startswith("0x")

    analysis = await _analyze(workflow_client, workflow_context["gov_header"], created["project_id"])
    assert "risk_score" in analysis

    public_detail = await workflow_client.get(f"/api/v1/projects/{created['project_id']}")
    assert public_detail.status_code == 200
    public_data = public_detail.json()["data"]
    assert int(public_data["funds_released_paise"]) >= 10000000
    assert "latest_analysis" in public_data

    txs = await workflow_client.get(f"/api/v1/projects/{created['project_id']}/transactions")
    proofs = await workflow_client.get(f"/api/v1/projects/{created['project_id']}/proofs")
    assert txs.status_code == 200
    assert proofs.status_code == 200
    tx_data = txs.json()["data"]
    proof_data = proofs.json()["data"]
    assert any(item.get("blockchain_tx_hash", "").startswith("0x") for item in tx_data)
    assert any(item.get("ipfs_url") for item in proof_data)

    web3, _contract = _build_web3_contract()
    if web3:
        receipt = await asyncio.to_thread(web3.eth.get_transaction_receipt, fund["blockchain_tx_hash"])
        assert int(receipt.status) == 1

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        gateway_response = await client.get(proof["ipfs_url"])
    assert gateway_response.status_code == 200

    elapsed = time.perf_counter() - started
    assert elapsed < 60, f"Pipeline took {elapsed:.2f}s"
    print(f"✅ Full pipeline verified in {elapsed:.2f}s")
