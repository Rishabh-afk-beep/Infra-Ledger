from app.config import Settings
from app.core.env_validator import validate_runtime_settings


def test_env_validator_warns_when_firebase_admin_missing():
    settings = Settings(
        MONGODB_URI="mongodb://localhost:27017",
        MONGODB_DB_NAME="infraledger",
        FIREBASE_SERVICE_ACCOUNT_JSON="",
        BLOCKCHAIN_ENABLED=False,
        PINATA_ENABLED=False,
    )
    errors, warnings = validate_runtime_settings(settings)
    assert errors == []
    assert any("FIREBASE_SERVICE_ACCOUNT_JSON" in warning for warning in warnings)


def test_env_validator_requires_blockchain_fields_when_enabled():
    settings = Settings(
        MONGODB_URI="mongodb://localhost:27017",
        MONGODB_DB_NAME="infraledger",
        FIREBASE_SERVICE_ACCOUNT_JSON="{}",
        BLOCKCHAIN_ENABLED=True,
        POLYGON_AMOY_RPC_URL="",
        DEPLOYER_PRIVATE_KEY="0x",
        CONTRACT_ADDRESS="0x",
        CONTRACT_ABI_JSON="[]",
        PINATA_ENABLED=False,
    )
    errors, _ = validate_runtime_settings(settings)
    assert any("POLYGON_AMOY_RPC_URL" in error for error in errors)
    assert any("DEPLOYER_PRIVATE_KEY" in error for error in errors)
    assert any("CONTRACT_ADDRESS" in error for error in errors)
    assert any("CONTRACT_ABI_JSON" in error for error in errors)


def test_env_validator_requires_pinata_fields_when_enabled():
    settings = Settings(
        MONGODB_URI="mongodb://localhost:27017",
        MONGODB_DB_NAME="infraledger",
        FIREBASE_SERVICE_ACCOUNT_JSON="{}",
        PINATA_ENABLED=True,
        PINATA_API_KEY="",
        PINATA_SECRET_API_KEY="",
        PINATA_GATEWAY_URL="",
        BLOCKCHAIN_ENABLED=False,
    )
    errors, _ = validate_runtime_settings(settings)
    assert any("PINATA_API_KEY" in error for error in errors)
    assert any("PINATA_SECRET_API_KEY" in error for error in errors)
    assert any("PINATA_GATEWAY_URL" in error for error in errors)
