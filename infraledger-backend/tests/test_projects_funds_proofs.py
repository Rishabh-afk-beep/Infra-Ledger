from datetime import UTC, datetime, timedelta

from app.routers import proofs as proofs_router
from app.services.ai_service import AIService

import pytest


def _project_payload(name: str = "NH-44 Bypass") -> dict:
    now = datetime.now(UTC)
    return {
        "name": name,
        "location": "Yelahanka, Karnataka",
        "contractor_id": "contractor-1",
        "total_budget_paise": 5000000000,
        "start_date": (now + timedelta(days=2)).isoformat(),
        "end_date": (now + timedelta(days=180)).isoformat(),
        "description": "Road widening and bypass construction",
    }


@pytest.mark.asyncio
async def test_project_create_and_list(api_client):
    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(),
    )
    assert create_response.status_code == 200
    created = create_response.json()["data"]
    assert created["name"] == "NH-44 Bypass"
    assert created["funds_released_paise"] == 0

    list_response = await api_client.get("/api/v1/projects?page=1&limit=20")
    assert list_response.status_code == 200
    payload = list_response.json()["data"]
    assert payload["pagination"]["total"] == 1
    assert payload["data"][0]["project_id"] == created["project_id"]


@pytest.mark.asyncio
async def test_projects_list_supports_budget_sort(api_client):
    payload1 = _project_payload(name="Project A")
    payload1["total_budget_paise"] = 10000000
    payload2 = _project_payload(name="Project B")
    payload2["total_budget_paise"] = 50000000

    await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=payload1,
    )
    await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=payload2,
    )

    response = await api_client.get("/api/v1/projects?page=1&limit=20&sort_by=budget&sort_order=desc")
    assert response.status_code == 200
    items = response.json()["data"]["data"]
    assert items[0]["name"] == "Project B"
    assert items[1]["name"] == "Project A"


@pytest.mark.asyncio
async def test_contractors_directory_endpoint(api_client):
    response = await api_client.get(
        "/api/v1/projects/contractors",
        headers={"Authorization": "Bearer government-token"},
    )
    assert response.status_code == 200
    payload = response.json()["data"]
    assert len(payload) >= 2
    assert payload[0]["firebase_uid"].startswith("contractor-")


@pytest.mark.asyncio
async def test_funds_release_success_and_budget_validation(api_client):
    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Airport Link Road"),
    )
    project_id = create_response.json()["data"]["project_id"]

    release_response = await api_client.post(
        f"/api/v1/projects/{project_id}/funds",
        headers={"Authorization": "Bearer government-token"},
        json={"amount_paise": 1200000000, "purpose": "Foundation completed"},
    )
    assert release_response.status_code == 200
    assert release_response.json()["data"]["blockchain_tx_hash"] == "0xTEST_FUND"

    over_release_response = await api_client.post(
        f"/api/v1/projects/{project_id}/funds",
        headers={"Authorization": "Bearer government-token"},
        json={"amount_paise": 9999999999, "purpose": "Invalid release"},
    )
    assert over_release_response.status_code == 400

    tx_response = await api_client.get(f"/api/v1/projects/{project_id}/transactions")
    assert tx_response.status_code == 200
    tx_list = tx_response.json()["data"]
    assert len(tx_list) == 1
    assert tx_list[0]["amount_paise"] == 1200000000


@pytest.mark.asyncio
async def test_funds_release_stores_custom_release_date_and_purpose_limit(api_client):
    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Custom Date Release"),
    )
    project_id = create_response.json()["data"]["project_id"]

    custom_date = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    ok_response = await api_client.post(
        f"/api/v1/projects/{project_id}/funds",
        headers={"Authorization": "Bearer government-token"},
        json={
            "amount_paise": 250000000,
            "purpose": "A" * 500,
            "release_date": custom_date,
        },
    )
    assert ok_response.status_code == 200
    data = ok_response.json()["data"]
    assert data["purpose"] == "A" * 500
    assert data["release_date"].startswith(custom_date[:19])

    too_long_response = await api_client.post(
        f"/api/v1/projects/{project_id}/funds",
        headers={"Authorization": "Bearer government-token"},
        json={
            "amount_paise": 1000000,
            "purpose": "B" * 501,
        },
    )
    assert too_long_response.status_code == 422


@pytest.mark.asyncio
async def test_proof_upload_success_and_role_guard(api_client):
    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Flyover Package A"),
    )
    project_id = create_response.json()["data"]["project_id"]

    files = {"file": ("progress.png", b"fake-bytes", "image/png")}
    form = {"description": "Week 2 progress"}
    proof_response = await api_client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers={"Authorization": "Bearer contractor-token"},
        files=files,
        data=form,
    )
    assert proof_response.status_code == 200
    proof_data = proof_response.json()["data"]
    assert isinstance(proof_data, list)
    assert len(proof_data) == 1
    assert proof_data[0]["ipfs_hash"].startswith("demo-")

    forbidden_response = await api_client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers={"Authorization": "Bearer government-token"},
        files=files,
        data=form,
    )
    assert forbidden_response.status_code == 403

    list_response = await api_client.get(f"/api/v1/projects/{project_id}/proofs")
    assert list_response.status_code == 200
    proof_list = list_response.json()["data"]
    assert len(proof_list) == 1
    assert proof_list[0]["file_name"] == "progress.png"


@pytest.mark.asyncio
async def test_proof_upload_multiple_files_in_single_submission(api_client):
    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Flyover Package B"),
    )
    project_id = create_response.json()["data"]["project_id"]

    files = [
        ("files", ("progress-1.png", b"fake-bytes-1", "image/png")),
        ("files", ("progress-2.pdf", b"fake-bytes-2", "application/pdf")),
    ]
    form = {"description": "Week 3 progress"}
    proof_response = await api_client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers={"Authorization": "Bearer contractor-token"},
        files=files,
        data=form,
    )
    assert proof_response.status_code == 200
    payload = proof_response.json()["data"]
    assert len(payload) == 2

    list_response = await api_client.get(f"/api/v1/projects/{project_id}/proofs")
    assert list_response.status_code == 200
    proof_list = list_response.json()["data"]
    assert len(proof_list) == 2

    project_response = await api_client.get(f"/api/v1/projects/{project_id}")
    assert project_response.status_code == 200
    assert project_response.json()["data"]["proof_count"] == 2


@pytest.mark.asyncio
async def test_proof_upload_rejects_description_over_500_chars(api_client):
    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Metro Package Description Guard"),
    )
    project_id = create_response.json()["data"]["project_id"]

    files = {"file": ("progress.png", b"fake-bytes", "image/png")}
    form = {"description": "A" * 501}
    proof_response = await api_client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers={"Authorization": "Bearer contractor-token"},
        files=files,
        data=form,
    )
    assert proof_response.status_code == 400


@pytest.mark.asyncio
async def test_proof_upload_persists_when_blockchain_unavailable(api_client, monkeypatch: pytest.MonkeyPatch):
    async def failing_add_proof(_project_id: int, _ipfs_hash: str) -> str:
        raise RuntimeError("insufficient funds")

    monkeypatch.setattr(proofs_router.service.blockchain, "add_proof", failing_add_proof)

    create_response = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Offline Chain Mode"),
    )
    project_id = create_response.json()["data"]["project_id"]

    files = {"file": ("progress.png", b"fake-bytes", "image/png")}
    form = {"description": "Chain can be synced later"}
    proof_response = await api_client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers={"Authorization": "Bearer contractor-token"},
        files=files,
        data=form,
    )

    assert proof_response.status_code == 200
    payload = proof_response.json()["data"]
    assert payload[0]["ipfs_hash"].startswith("demo-")
    assert payload[0]["blockchain_tx_hash"] == ""
    assert payload[0]["blockchain_status"] == "pending"


@pytest.mark.asyncio
async def test_duplicate_project_creation_returns_conflict(api_client):
    payload = _project_payload(name="Metro Phase 1")

    first = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=payload,
    )
    assert first.status_code == 200

    duplicate = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=payload,
    )
    assert duplicate.status_code == 409


@pytest.mark.asyncio
async def test_project_metadata_lock_after_first_fund_release(api_client):
    created = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Tunnel Segment A"),
    )
    project_id = created.json()["data"]["project_id"]

    released = await api_client.post(
        f"/api/v1/projects/{project_id}/funds",
        headers={"Authorization": "Bearer government-token"},
        json={"amount_paise": 1000000000, "purpose": "Initial milestone"},
    )
    assert released.status_code == 200

    patch = await api_client.patch(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": "Bearer government-token"},
        json={"name": "Tunnel Segment A - Renamed"},
    )
    assert patch.status_code == 400


@pytest.mark.asyncio
async def test_proof_upload_rejects_unsupported_file_type(api_client):
    created = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Canal Modernization"),
    )
    project_id = created.json()["data"]["project_id"]

    files = {"file": ("malware.exe", b"MZ", "application/x-msdownload")}
    form = {"description": "Should fail"}
    upload = await api_client.post(
        f"/api/v1/projects/{project_id}/proofs",
        headers={"Authorization": "Bearer contractor-token"},
        files=files,
        data=form,
    )
    assert upload.status_code == 400


@pytest.mark.asyncio
async def test_missing_auth_header_returns_401(api_client):
    create = await api_client.post("/api/v1/projects", json=_project_payload(name="No Auth Project"))
    assert create.status_code == 401


@pytest.mark.asyncio
async def test_auth_verify_endpoint(api_client):
    response = await api_client.post(
        "/api/v1/auth/verify",
        headers={"Authorization": "Bearer government-token"},
    )
    assert response.status_code == 200
    payload = response.json()["data"]
    assert payload["uid"] == "gov-1"
    assert payload["role"] == "government"


@pytest.mark.asyncio
async def test_project_get_and_patch_before_release(api_client):
    created = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Bridge Segment X"),
    )
    project_id = created.json()["data"]["project_id"]

    get_response = await api_client.get(f"/api/v1/projects/{project_id}")
    assert get_response.status_code == 200
    assert get_response.json()["data"]["name"] == "Bridge Segment X"

    patch_response = await api_client.patch(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": "Bearer government-token"},
        json={"description": "Updated description before release", "completion_percentage": 10},
    )
    assert patch_response.status_code == 200
    patched = patch_response.json()["data"]
    assert patched["description"] == "Updated description before release"
    assert patched["completion_percentage"] == 10


@pytest.mark.asyncio
async def test_analytics_endpoints_analyze_dashboard_review(api_client):
    created = await api_client.post(
        "/api/v1/projects",
        headers={"Authorization": "Bearer government-token"},
        json=_project_payload(name="Dam Package 3"),
    )
    project_id = created.json()["data"]["project_id"]

    analyze_response = await api_client.post(
        f"/api/v1/projects/{project_id}/analyze",
        headers={"Authorization": "Bearer government-token"},
    )
    assert analyze_response.status_code == 200
    analyze_data = analyze_response.json()["data"]
    assert analyze_data["project_id"] == project_id
    assert analyze_data["risk_level"] in {"normal", "medium", "high"}
    assert "explanation" in analyze_data
    assert "triggered_rules" in analyze_data
    assert "shap_importance" in analyze_data

    project_after_analyze = await api_client.get(f"/api/v1/projects/{project_id}")
    assert project_after_analyze.status_code == 200
    project_payload = project_after_analyze.json()["data"]
    assert project_payload["last_analyzed_at"] is not None
    assert project_payload["latest_analysis"]["project_id"] == project_id

    trend_response = await api_client.get(f"/api/v1/projects/{project_id}/risk-trend")
    assert trend_response.status_code == 200
    trend_payload = trend_response.json()["data"]
    assert len(trend_payload) >= 1
    assert trend_payload[-1]["project_id"] == project_id

    dashboard_response = await api_client.get("/api/v1/analytics/dashboard")
    assert dashboard_response.status_code == 200
    dashboard = dashboard_response.json()["data"]
    assert "total_projects" in dashboard
    assert "total_transactions" in dashboard
    assert "total_proofs" in dashboard

    review_response = await api_client.patch(
        f"/api/v1/projects/{project_id}/analysis/review",
        headers={"Authorization": "Bearer government-token"},
        json={"review_note": "Reviewed, acceptable variance"},
    )
    assert review_response.status_code == 200
    review = review_response.json()["data"]
    assert review["reviewed_by"] == "gov-1"
    assert review["review_note"] == "Reviewed, acceptable variance"


def test_ai_model_flags_required_high_risk_case():
    service = AIService()
    score, level = service.score_features(
        funds_released_pct=80,
        completion_pct=10,
        proof_count=0,
        days_since_start=45,
        fund_release_frequency=2.0,
    )
    assert score > 0.6
    assert level == "high"


def test_ai_model_keeps_required_normal_case_unflagged():
    service = AIService()
    score, level = service.score_features(
        funds_released_pct=30,
        completion_pct=35,
        proof_count=5,
        days_since_start=45,
        fund_release_frequency=0.6,
    )
    assert score < 0.3
    assert level == "normal"
