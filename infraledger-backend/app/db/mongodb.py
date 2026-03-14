from typing import Any
from urllib.parse import quote_plus, unquote_plus

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, TEXT

from app.config import get_settings

settings = get_settings()
client: AsyncIOMotorClient | None = None
database: AsyncIOMotorDatabase | None = None


def _sanitize_mongodb_uri(uri: str) -> str:
    if not uri.startswith(("mongodb://", "mongodb+srv://")):
        return uri

    scheme, remainder = uri.split("://", 1)
    authority, sep, tail = remainder.partition("/")

    if "@" not in authority:
        return uri

    userinfo, hostinfo = authority.rsplit("@", 1)
    if ":" not in userinfo:
        return uri

    username, password = userinfo.split(":", 1)
    safe_username = quote_plus(unquote_plus(username))
    safe_password = quote_plus(unquote_plus(password))
    rebuilt_authority = f"{safe_username}:{safe_password}@{hostinfo}"
    rebuilt_remainder = f"{rebuilt_authority}{sep}{tail}" if sep else rebuilt_authority
    return f"{scheme}://{rebuilt_remainder}"


def get_db() -> AsyncIOMotorDatabase:
    if database is None:
        raise RuntimeError("Database is not initialized")
    return database


async def connect_to_mongo() -> None:
    global client, database
    if client is None:
        mongodb_uri = _sanitize_mongodb_uri(settings.mongodb_uri)
        client = AsyncIOMotorClient(mongodb_uri)
        database = client[settings.mongodb_db_name]


async def close_mongo_connection() -> None:
    global client, database
    if client is not None:
        client.close()
    client = None
    database = None


def users_collection() -> Any:
    return get_db().users


def projects_collection() -> Any:
    return get_db().projects


def transactions_collection() -> Any:
    return get_db().transactions


def proofs_collection() -> Any:
    return get_db().proofs


def analysis_collection() -> Any:
    return get_db().analysis


async def get_user_by_firebase_uid(firebase_uid: str) -> dict[str, Any] | None:
    return await users_collection().find_one({"firebase_uid": firebase_uid, "is_active": True})


def serialize_mongo(value: Any) -> Any:
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, list):
        return [serialize_mongo(item) for item in value]
    if isinstance(value, dict):
        return {key: serialize_mongo(val) for key, val in value.items()}
    return value


async def upsert_user_profile(
    *,
    firebase_uid: str,
    email: str,
    role: str,
    display_name: str | None,
    organization: str | None,
    now,
) -> dict[str, Any]:
    update_data = {
        "$set": {
            "email": email,
            "role": role,
            "display_name": display_name,
            "organization": organization,
            "is_active": True,
            "updated_at": now,
        },
        "$setOnInsert": {
            "firebase_uid": firebase_uid,
            "created_at": now,
        },
    }
    await users_collection().update_one({"firebase_uid": firebase_uid}, update_data, upsert=True)
    user = await users_collection().find_one({"firebase_uid": firebase_uid})
    if not user:
        raise RuntimeError("Failed to create or fetch user profile")
    return user


async def ensure_indexes() -> None:
    await users_collection().create_index([("firebase_uid", ASCENDING)], unique=True)
    await users_collection().create_index([("role", ASCENDING)])

    await projects_collection().create_index([("project_id", ASCENDING)], unique=True)
    await projects_collection().create_index([("status", ASCENDING)])
    await projects_collection().create_index([("contractor_id", ASCENDING)])
    await projects_collection().create_index([("government_id", ASCENDING)])
    await projects_collection().create_index([("location", TEXT), ("name", TEXT)])
    await projects_collection().create_index([("created_at", DESCENDING)])

    await transactions_collection().create_index([("project_id", ASCENDING)])
    await transactions_collection().create_index([("blockchain_tx_hash", ASCENDING)], unique=True)
    await transactions_collection().create_index([("status", ASCENDING)])
    await transactions_collection().create_index([("created_at", DESCENDING)])

    await proofs_collection().create_index([("project_id", ASCENDING)])
    try:
        await proofs_collection().drop_index("ipfs_hash_1")
    except Exception:
        pass
    await proofs_collection().create_index([("ipfs_hash", ASCENDING)])
    await proofs_collection().create_index([("created_at", DESCENDING)])

    await analysis_collection().create_index([("risk_level", ASCENDING)])
    await analysis_collection().create_index([("project_id", ASCENDING), ("analyzed_at", DESCENDING)])
