from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "InfraLedger API"
    app_version: str = "1.0.0"
    app_env: str = "development"

    api_prefix: str = "/api/v1"
    cors_allowed_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174",
        alias="CORS_ALLOWED_ORIGINS",
    )

    mongodb_uri: str = Field(default="mongodb://localhost:27017", alias="MONGODB_URI")
    mongodb_db_name: str = Field(default="infraledger", alias="MONGODB_DB_NAME")

    firebase_service_account_json: str | None = Field(default=None, alias="FIREBASE_SERVICE_ACCOUNT_JSON")

    polygon_amoy_rpc_url: str | None = Field(default=None, alias="POLYGON_AMOY_RPC_URL")
    deployer_private_key: str | None = Field(default=None, alias="DEPLOYER_PRIVATE_KEY")
    contract_address: str | None = Field(default=None, alias="CONTRACT_ADDRESS")
    contract_abi_json: str | None = Field(default=None, alias="CONTRACT_ABI_JSON")
    blockchain_enabled: bool = Field(default=False, alias="BLOCKCHAIN_ENABLED")

    pinata_api_key: str | None = Field(default=None, alias="PINATA_API_KEY")
    pinata_secret_api_key: str | None = Field(default=None, alias="PINATA_SECRET_API_KEY")
    pinata_gateway_url: str = Field(default="https://gateway.pinata.cloud/ipfs/", alias="PINATA_GATEWAY_URL")
    pinata_enabled: bool = Field(default=False, alias="PINATA_ENABLED")

    ai_analysis_cron: str = Field(default="0 */6 * * *", alias="AI_ANALYSIS_CRON")
    ai_cron_interval_hours: int = Field(default=6, alias="AI_CRON_INTERVAL_HOURS")
    max_upload_size_mb: int = Field(default=10, alias="MAX_UPLOAD_SIZE_MB")
    rate_limit_per_minute: int = Field(default=100, alias="RATE_LIMIT_PER_MINUTE")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
