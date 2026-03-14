from __future__ import annotations

import asyncio
import json
import sys
from dataclasses import dataclass
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import httpx
from httpx import AsyncClient
from fastapi.testclient import TestClient
from pymongo import MongoClient
from web3 import Web3

from app.config import get_settings
from app.main import app


@dataclass
class CheckResult:
    name: str
    passed: bool
    detail: str
    critical: bool = True


def _print_result(result: CheckResult) -> None:
    status = "PASS" if result.passed else "FAIL"
    print(f"[{status}] {result.name}: {result.detail}")


def check_required_env() -> CheckResult:
    settings = get_settings()
    required = {
        "MONGODB_URI": settings.mongodb_uri,
        "MONGODB_DB_NAME": settings.mongodb_db_name,
        "PINATA_ENABLED": str(settings.pinata_enabled),
        "PINATA_GATEWAY_URL": settings.pinata_gateway_url,
        "BLOCKCHAIN_ENABLED": str(settings.blockchain_enabled),
    }

    missing = [key for key, value in required.items() if value is None or str(value).strip() == ""]
    if missing:
        return CheckResult("required_env", False, f"Missing/empty: {', '.join(missing)}")
    return CheckResult("required_env", True, "Required core env values are present")


def check_app_routes() -> list[CheckResult]:
    results: list[CheckResult] = []
    try:
        with TestClient(app) as client:
            health = client.get("/health")
            results.append(
                CheckResult(
                    "app_health_route",
                    health.status_code == 200,
                    f"status={health.status_code}",
                )
            )

            public_projects = client.get("/api/v1/projects")
            results.append(
                CheckResult(
                    "app_public_projects",
                    public_projects.status_code == 200,
                    f"status={public_projects.status_code}",
                )
            )
    except Exception as exc:
        results.append(CheckResult("app_health_route", False, str(exc)))
        results.append(CheckResult("app_public_projects", False, "Skipped due to app startup failure"))
    return results


def check_mongodb() -> CheckResult:
    settings = get_settings()
    try:
        with MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=6000) as client:
            client.admin.command("ping")
        return CheckResult("mongodb_ping", True, "MongoDB ping successful")
    except Exception as exc:
        return CheckResult("mongodb_ping", False, str(exc))


async def check_pinata() -> CheckResult:
    settings = get_settings()
    if not settings.pinata_enabled:
        return CheckResult("pinata_upload", True, "Skipped (PINATA_ENABLED=false)", critical=False)

    if not settings.pinata_api_key or not settings.pinata_secret_api_key:
        return CheckResult("pinata_upload", False, "PINATA_ENABLED=true but API key/secret missing")

    headers = {
        "pinata_api_key": settings.pinata_api_key,
        "pinata_secret_api_key": settings.pinata_secret_api_key,
    }
    payload = b"infra-smoke-check"

    try:
        async with AsyncClient(timeout=45.0) as client:
            upload = await client.post(
                "https://api.pinata.cloud/pinning/pinFileToIPFS",
                headers=headers,
                files={"file": ("smoke-check.txt", payload)},
            )
        if upload.status_code >= 400:
            try:
                detail = json.dumps(upload.json())
            except Exception:
                detail = upload.text[:300]
            return CheckResult("pinata_upload", False, f"status={upload.status_code} body={detail}")

        cid = upload.json().get("IpfsHash", "")
        if not cid:
            return CheckResult("pinata_upload", False, "Upload response missing IpfsHash")

        gateway = f"{settings.pinata_gateway_url.rstrip('/')}/{cid}"
        async with AsyncClient(timeout=30.0) as client:
            fetch = await client.get(gateway)
        if fetch.status_code != 200:
            return CheckResult("pinata_upload", False, f"CID created {cid} but gateway status={fetch.status_code}")

        return CheckResult("pinata_upload", True, f"CID={cid}")
    except Exception as exc:
        return CheckResult("pinata_upload", False, str(exc))


def check_blockchain_rpc() -> CheckResult:
    settings = get_settings()
    if not settings.blockchain_enabled:
        return CheckResult("blockchain_rpc", True, "Skipped (BLOCKCHAIN_ENABLED=false)", critical=False)

    if not settings.polygon_amoy_rpc_url:
        return CheckResult("blockchain_rpc", False, "BLOCKCHAIN_ENABLED=true but POLYGON_AMOY_RPC_URL missing")

    try:
        web3 = Web3(Web3.HTTPProvider(settings.polygon_amoy_rpc_url, request_kwargs={"timeout": 15}))
        chain_id = web3.eth.chain_id
        return CheckResult("blockchain_rpc", chain_id > 0, f"chain_id={chain_id}")
    except Exception as exc:
        return CheckResult("blockchain_rpc", False, str(exc))


async def main() -> int:
    results: list[CheckResult] = []

    results.append(check_required_env())
    results.extend(check_app_routes())
    results.append(check_mongodb())
    results.append(await check_pinata())
    results.append(check_blockchain_rpc())

    for result in results:
        _print_result(result)

    critical_failed = [item for item in results if item.critical and not item.passed]
    print()
    if critical_failed:
        print(f"Smoke check failed: {len(critical_failed)} critical check(s) failed")
        return 1

    print("Smoke check passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
