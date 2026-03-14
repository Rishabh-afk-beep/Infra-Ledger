from __future__ import annotations

import copy
import json
import os
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import firebase_admin
import httpx
import pytest
import pytest_asyncio
from dotenv import load_dotenv
from fastapi import Header, HTTPException
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials as firebase_credentials
from httpx import ASGITransport, AsyncClient

from app.config import get_settings
from app.db.mongodb import (
    close_mongo_connection,
    connect_to_mongo,
    ensure_indexes,
    get_db,
    upsert_user_profile,
)
from app.dependencies import get_current_user
from app.main import app
from app.models.user import UserContext
from app.routers import funds, projects, proofs
from app.services import ai_service, fund_service, project_service, proof_service


def _matches(document: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, value in query.items():
        current = document.get(key)
        if isinstance(value, dict):
            if "$regex" in value:
                candidate = str(current or "")
                pattern = str(value["$regex"])
                if pattern.startswith("^") and pattern.endswith("$"):
                    pattern = pattern[1:-1]
                if value.get("$options") == "i":
                    if candidate.lower() != pattern.lower():
                        return False
                elif candidate != pattern:
                    return False
            elif "$in" in value:
                if current not in value["$in"]:
                    return False
            else:
                if current != value:
                    return False
        else:
            if current != value:
                return False
    return True


class FakeCursor:
    def __init__(self, items: list[dict[str, Any]]) -> None:
        self._items = [copy.deepcopy(i) for i in items]
        self._skip = 0
        self._limit: int | None = None

    def skip(self, value: int) -> "FakeCursor":
        self._skip = value
        return self

    def limit(self, value: int) -> "FakeCursor":
        self._limit = value
        return self

    def sort(self, key: str, direction: int) -> "FakeCursor":
        reverse = direction < 0
        self._items.sort(key=lambda item: item.get(key) or datetime.min.replace(tzinfo=UTC), reverse=reverse)
        return self

    async def to_list(self, length: int | None = None) -> list[dict[str, Any]]:
        data = self._items[self._skip :]
        if self._limit is not None:
            data = data[: self._limit]
        if length is not None:
            data = data[:length]
        return [copy.deepcopy(i) for i in data]

    def __aiter__(self):
        self._iter_data = self._items[self._skip :]
        if self._limit is not None:
            self._iter_data = self._iter_data[: self._limit]
        self._iter_idx = 0
        return self

    async def __anext__(self):
        if self._iter_idx >= len(self._iter_data):
            raise StopAsyncIteration
        value = copy.deepcopy(self._iter_data[self._iter_idx])
        self._iter_idx += 1
        return value


@dataclass
class InsertOneResult:
    inserted_id: str


class FakeCollection:
    def __init__(self) -> None:
        self.items: list[dict[str, Any]] = []

    async def find_one(self, query: dict[str, Any], sort: list[tuple[str, int]] | None = None) -> dict[str, Any] | None:
        matches = [item for item in self.items if _matches(item, query)]
        if sort and matches:
            key, direction = sort[0]
            matches.sort(key=lambda item: item.get(key) or datetime.min.replace(tzinfo=UTC), reverse=direction < 0)
        return copy.deepcopy(matches[0]) if matches else None

    def find(self, query: dict[str, Any]) -> FakeCursor:
        matches = [item for item in self.items if _matches(item, query)]
        return FakeCursor(matches)

    async def insert_one(self, document: dict[str, Any]) -> InsertOneResult:
        doc = copy.deepcopy(document)
        if "_id" not in doc:
            doc["_id"] = f"fake-{len(self.items)+1}"
        self.items.append(doc)
        return InsertOneResult(inserted_id=str(doc["_id"]))

    async def update_one(self, query: dict[str, Any], update: dict[str, Any]) -> None:
        for idx, item in enumerate(self.items):
            if _matches(item, query):
                if "$set" in update:
                    for key, value in update["$set"].items():
                        item[key] = value
                if "$inc" in update:
                    for key, value in update["$inc"].items():
                        item[key] = item.get(key, 0) + value
                self.items[idx] = item
                return

    async def count_documents(self, query: dict[str, Any]) -> int:
        return len([item for item in self.items if _matches(item, query)])

    async def create_index(self, *_args, **_kwargs) -> None:
        return None


@pytest.fixture
async def api_client(monkeypatch: pytest.MonkeyPatch):
    fake_projects = FakeCollection()
    fake_transactions = FakeCollection()
    fake_proofs = FakeCollection()
    fake_analysis = FakeCollection()
    fake_users = FakeCollection()
    fake_users.items.extend(
        [
            {
                "_id": "u1",
                "firebase_uid": "contractor-1",
                "email": "contractor1@test.com",
                "role": "contractor",
                "display_name": "Contractor One",
                "organization": "Infra Build Co",
                "is_active": True,
                "updated_at": datetime.now(UTC),
            },
            {
                "_id": "u2",
                "firebase_uid": "contractor-2",
                "email": "contractor2@test.com",
                "role": "contractor",
                "display_name": "Contractor Two",
                "organization": "RoadWorks Pvt Ltd",
                "is_active": True,
                "updated_at": datetime.now(UTC),
            },
        ]
    )

    monkeypatch.setattr(project_service, "projects_collection", lambda: fake_projects)
    monkeypatch.setattr(project_service, "users_collection", lambda: fake_users)
    monkeypatch.setattr(fund_service, "projects_collection", lambda: fake_projects)
    monkeypatch.setattr(fund_service, "transactions_collection", lambda: fake_transactions)
    monkeypatch.setattr(proof_service, "projects_collection", lambda: fake_projects)
    monkeypatch.setattr(proof_service, "proofs_collection", lambda: fake_proofs)
    monkeypatch.setattr(ai_service, "projects_collection", lambda: fake_projects)
    monkeypatch.setattr(ai_service, "transactions_collection", lambda: fake_transactions)
    monkeypatch.setattr(ai_service, "proofs_collection", lambda: fake_proofs)
    monkeypatch.setattr(ai_service, "analysis_collection", lambda: fake_analysis)

    async def fake_create_project(*_args, **_kwargs) -> tuple[str, int]:
        return "0xTEST_CREATE", 101

    async def fake_release_funds(_project_id: int, _amount_paise: int) -> str:
        return "0xTEST_FUND"

    async def fake_add_proof(_project_id: int, _ipfs_hash: str) -> str:
        return "0xTEST_PROOF"

    monkeypatch.setattr(projects.service.blockchain, "create_project", fake_create_project)
    monkeypatch.setattr(funds.service.blockchain, "release_funds", fake_release_funds)
    monkeypatch.setattr(proofs.service.blockchain, "add_proof", fake_add_proof)
    monkeypatch.setattr(proofs.service.settings, "pinata_enabled", False)

    async def override_current_user(authorization: str | None = Header(default=None)) -> UserContext:
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(status_code=401, detail="Missing token")
        token = authorization.replace("Bearer ", "", 1)
        mapping = {
            "government-token": UserContext(uid="gov-1", role="government", email="gov@test.com"),
            "contractor-token": UserContext(uid="contractor-1", role="contractor", email="con@test.com"),
            "citizen-token": UserContext(uid="citizen-1", role="citizen", email="cit@test.com"),
        }
        user = mapping.get(token)
        if not user:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user

    app.dependency_overrides[get_current_user] = override_current_user

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client

    app.dependency_overrides.clear()


TEST_GOV_EMAIL = "test_gov@infraledger.io"
TEST_CONTRACTOR_EMAIL = "test_contractor@infraledger.io"
TEST_OTHER_CONTRACTOR_EMAIL = "test_other_contractor@infraledger.io"
TEST_USER_PASSWORD = os.getenv("TEST_USER_PASSWORD", "InfraLedger@123")


def _load_backend_env() -> None:
    load_dotenv(".env", override=False)


def _ensure_firebase_admin() -> None:
    if firebase_admin._apps:
        return
    settings = get_settings()
    raw = settings.firebase_service_account_json or ""
    if not raw.strip():
        raise RuntimeError("FIREBASE_SERVICE_ACCOUNT_JSON is required for blockchain workflow tests")
    cred = firebase_credentials.Certificate(json.loads(raw))
    firebase_admin.initialize_app(cred)


def _required_workflow_env_present() -> tuple[bool, list[str]]:
    settings = get_settings()
    missing: list[str] = []
    required = {
        "FIREBASE_WEB_API_KEY": os.getenv("FIREBASE_WEB_API_KEY"),
        "MONGODB_URI": settings.mongodb_uri,
        "MONGODB_DB_NAME": settings.mongodb_db_name,
        "FIREBASE_SERVICE_ACCOUNT_JSON": settings.firebase_service_account_json,
    }
    for key, value in required.items():
        if value is None or (isinstance(value, str) and not value.strip()):
            missing.append(key)
    return (len(missing) == 0, missing)


async def get_firebase_token(email: str, password: str) -> str:
    _load_backend_env()
    api_key = os.getenv("FIREBASE_WEB_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("FIREBASE_WEB_API_KEY is required")

    url = f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={api_key}"
    payload = {
        "email": email,
        "password": password,
        "returnSecureToken": True,
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(url, json=payload)
    response.raise_for_status()
    body = response.json()
    token = body.get("idToken")
    if not token:
        raise RuntimeError(f"Firebase login did not return idToken for {email}")
    return token


async def get_auth_header(email: str, password: str) -> dict[str, str]:
    token = await get_firebase_token(email=email, password=password)
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture(scope="module", loop_scope="module")
async def workflow_client():
    _load_backend_env()
    ok, missing = _required_workflow_env_present()
    if not ok:
        pytest.skip(f"Missing required env for workflow tests: {', '.join(missing)}")

    await connect_to_mongo()
    await ensure_indexes()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest_asyncio.fixture(scope="module", loop_scope="module")
async def workflow_context(workflow_client):
    _load_backend_env()
    _ensure_firebase_admin()
    now = datetime.now(UTC)

    seeded_users: dict[str, str] = {}

    async def _ensure_user(email: str, role: str) -> str:
        try:
            user = firebase_auth.get_user_by_email(email)
            firebase_auth.update_user(user.uid, password=TEST_USER_PASSWORD)
            uid = user.uid
        except firebase_auth.UserNotFoundError:
            created = firebase_auth.create_user(email=email, password=TEST_USER_PASSWORD, email_verified=True)
            uid = created.uid

        await upsert_user_profile(
            firebase_uid=uid,
            email=email,
            role=role,
            display_name=email.split("@")[0],
            organization="InfraLedger QA",
            now=now,
        )
        seeded_users[email] = uid
        return uid

    gov_uid = await _ensure_user(TEST_GOV_EMAIL, "government")
    contractor_uid = await _ensure_user(TEST_CONTRACTOR_EMAIL, "contractor")
    other_contractor_uid = await _ensure_user(TEST_OTHER_CONTRACTOR_EMAIL, "contractor")

    gov_header = await get_auth_header(TEST_GOV_EMAIL, TEST_USER_PASSWORD)
    contractor_header = await get_auth_header(TEST_CONTRACTOR_EMAIL, TEST_USER_PASSWORD)

    seed_project_payload = {
        "name": "TEST - Seed Project",
        "description": "Seed project for blockchain workflow tests",
        "location": "Yelahanka, Karnataka",
        "total_budget_paise": 50000000,
        "contractor_id": contractor_uid,
        "start_date": "2026-03-14T00:00:00+00:00",
        "end_date": "2026-12-31T00:00:00+00:00",
    }

    seed_response = await workflow_client.post("/api/v1/projects", headers=gov_header, json=seed_project_payload)
    if seed_response.status_code not in {200, 201, 409}:
        raise RuntimeError(f"Failed to seed test project: {seed_response.status_code} {seed_response.text}")

    seed_project_id = None
    seed_chain_project_id = None
    if seed_response.status_code in {200, 201}:
        seed_data = seed_response.json().get("data", {})
        seed_project_id = seed_data.get("project_id")
        seed_chain_project_id = seed_data.get("blockchain_project_id")
    else:
        seeded = await get_db().projects.find_one({"name": "TEST - Seed Project"})
        if seeded:
            seed_project_id = seeded.get("project_id")
            seed_chain_project_id = seeded.get("blockchain_project_id")

    state = {
        "gov_uid": gov_uid,
        "contractor_uid": contractor_uid,
        "other_contractor_uid": other_contractor_uid,
        "gov_header": gov_header,
        "contractor_header": contractor_header,
        "seeded_users": seeded_users,
        "seed_project_id": seed_project_id,
        "seed_chain_project_id": seed_chain_project_id,
        "created_project_ids": set([pid for pid in [seed_project_id] if pid]),
    }

    yield state

    project_ids = [pid for pid in state["created_project_ids"] if pid]
    if project_ids:
        await get_db().transactions.delete_many({"project_id": {"$in": project_ids}})
        await get_db().proofs.delete_many({"project_id": {"$in": project_ids}})
        await get_db().analysis.delete_many({"project_id": {"$in": project_ids}})
        await get_db().projects.delete_many({"project_id": {"$in": project_ids}})

    await get_db().projects.delete_many({"name": {"$regex": "^TEST - "}})

    user_uids = [uid for uid in seeded_users.values() if uid]
    if user_uids:
        await get_db().users.delete_many({"firebase_uid": {"$in": user_uids}})
    for uid in user_uids:
        try:
            firebase_auth.delete_user(uid)
        except Exception:
            pass

    await close_mongo_connection()
