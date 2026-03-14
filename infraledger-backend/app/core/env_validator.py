from __future__ import annotations

import json

from app.config import Settings


PLACEHOLDER_VALUES = {"", "0x", "[]"}


def validate_runtime_settings(settings: Settings) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    if not settings.mongodb_uri.strip():
        errors.append("MONGODB_URI is required")
    if not settings.mongodb_db_name.strip():
        errors.append("MONGODB_DB_NAME is required")

    if settings.pinata_enabled:
        if not settings.pinata_api_key or settings.pinata_api_key.strip() in PLACEHOLDER_VALUES:
            errors.append("PINATA_API_KEY must be set when PINATA_ENABLED=true")
        if not settings.pinata_secret_api_key or settings.pinata_secret_api_key.strip() in PLACEHOLDER_VALUES:
            errors.append("PINATA_SECRET_API_KEY must be set when PINATA_ENABLED=true")
        if not settings.pinata_gateway_url or settings.pinata_gateway_url.strip() in PLACEHOLDER_VALUES:
            errors.append("PINATA_GATEWAY_URL must be set when PINATA_ENABLED=true")

    if settings.blockchain_enabled:
        if not settings.polygon_amoy_rpc_url or settings.polygon_amoy_rpc_url.strip() in PLACEHOLDER_VALUES:
            errors.append("POLYGON_AMOY_RPC_URL must be set when BLOCKCHAIN_ENABLED=true")
        if not settings.deployer_private_key or settings.deployer_private_key.strip() in PLACEHOLDER_VALUES:
            errors.append("DEPLOYER_PRIVATE_KEY must be set when BLOCKCHAIN_ENABLED=true")
        if not settings.contract_address or settings.contract_address.strip() in PLACEHOLDER_VALUES:
            errors.append("CONTRACT_ADDRESS must be set when BLOCKCHAIN_ENABLED=true")
        if not settings.contract_abi_json or settings.contract_abi_json.strip() in PLACEHOLDER_VALUES:
            errors.append("CONTRACT_ABI_JSON must be set when BLOCKCHAIN_ENABLED=true")
        else:
            try:
                json.loads(settings.contract_abi_json)
            except Exception:
                errors.append("CONTRACT_ABI_JSON must be valid JSON")

    firebase_service_json = settings.firebase_service_account_json or ""
    if not firebase_service_json.strip():
        warnings.append("FIREBASE_SERVICE_ACCOUNT_JSON is empty; protected endpoints will return 503")
    else:
        try:
            json.loads(firebase_service_json)
        except Exception:
            errors.append("FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON")

    return errors, warnings
