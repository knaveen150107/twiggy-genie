"""MongoDB Atlas async connection management and index initialization."""

from __future__ import annotations

import logging
from typing import Optional

import certifi
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, IndexModel

from app.config import get_settings

logger = logging.getLogger(__name__)

# Collection names
USERS_COL = "users"
RESTAURANTS_COL = "restaurants"
DISHES_COL = "dishes"
CARTS_COL = "carts"
ORDERS_COL = "orders"
CONFIRMATIONS_COL = "confirmations"
OTPS_COL = "otps"


class MongoManager:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None


mongo = MongoManager()


def _client_kwargs(uri: str) -> dict:
    kwargs: dict = {
        "serverSelectionTimeoutMS": 10000,
    }
    if uri.startswith("mongodb+srv://") or "tls=true" in uri.lower():
        kwargs["tlsCAFile"] = certifi.where()
    return kwargs


async def connect_to_mongo() -> AsyncIOMotorDatabase:
    """Connect to MongoDB Atlas (or configured URI) and ensure indexes."""
    settings = get_settings()
    if mongo.client is None:
        logger.info("Connecting to MongoDB database '%s'", settings.mongodb_db_name)
        mongo.client = AsyncIOMotorClient(
            settings.mongodb_uri,
            **_client_kwargs(settings.mongodb_uri),
        )
        mongo.db = mongo.client[settings.mongodb_db_name]
    await ensure_indexes(mongo.db)
    return mongo.db


async def close_mongo_connection() -> None:
    if mongo.client is not None:
        mongo.client.close()
        mongo.client = None
        mongo.db = None
        logger.info("Closed MongoDB connection")


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create idempotent indexes for all Day 1+ collections."""
    await db[USERS_COL].create_indexes(
        [
            IndexModel([("email", ASCENDING)], unique=True, name="uniq_users_email"),
            IndexModel([("phone", ASCENDING)], unique=True, sparse=True, name="uniq_users_phone"),
            IndexModel([("is_eval", ASCENDING)], name="idx_users_is_eval"),
        ]
    )
    await db[RESTAURANTS_COL].create_indexes(
        [
            IndexModel([("city", ASCENDING), ("is_open", ASCENDING)], name="idx_rest_city_open"),
            IndexModel([("cuisine", ASCENDING)], name="idx_rest_cuisine"),
            IndexModel([("rating", DESCENDING)], name="idx_rest_rating"),
            IndexModel([("price_band", ASCENDING)], name="idx_rest_price_band"),
            IndexModel([("name", ASCENDING)], name="idx_rest_name"),
        ]
    )
    await db[DISHES_COL].create_indexes(
        [
            IndexModel([("restaurant_id", ASCENDING)], name="idx_dishes_restaurant"),
            IndexModel([("veg_type", ASCENDING)], name="idx_dishes_veg_type"),
            IndexModel([("jain_friendly", ASCENDING)], name="idx_dishes_jain"),
            IndexModel([("price", ASCENDING)], name="idx_dishes_price"),
            IndexModel([("allergens", ASCENDING)], name="idx_dishes_allergens"),
        ]
    )
    await db[CARTS_COL].create_indexes(
        [
            IndexModel([("user_id", ASCENDING)], unique=True, name="uniq_cart_user"),
        ]
    )
    await db[ORDERS_COL].create_indexes(
        [
            IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="idx_orders_user_created"),
            IndexModel([("status", ASCENDING)], name="idx_orders_status"),
        ]
    )
    await db[CONFIRMATIONS_COL].create_indexes(
        [
            IndexModel([("user_id", ASCENDING)], name="idx_confirm_user"),
            IndexModel([("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_confirm_expires"),
        ]
    )
    await db[OTPS_COL].create_indexes(
        [
            IndexModel([("target", ASCENDING)], name="idx_otps_target"),
            IndexModel([("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_otps_expires"),
        ]
    )


def get_database() -> AsyncIOMotorDatabase:
    """FastAPI dependency returning the active Motor database handle (lazy-init safe for serverless)."""
    if mongo.db is None:
        settings = get_settings()
        mongo.client = AsyncIOMotorClient(
            settings.mongodb_uri,
            **_client_kwargs(settings.mongodb_uri),
        )
        mongo.db = mongo.client[settings.mongodb_db_name]
    return mongo.db
