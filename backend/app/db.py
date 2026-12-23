"""MongoDB Atlas async connection management (serverless-safe for Vercel)."""

from __future__ import annotations

import asyncio
import logging
import os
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

IS_SERVERLESS = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))


class MongoManager:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None
    loop: Optional[asyncio.AbstractEventLoop] = None
    indexes_ready: bool = False


mongo = MongoManager()


def _client_kwargs(uri: str) -> dict:
    kwargs: dict = {
        "serverSelectionTimeoutMS": 5000,
        "connectTimeoutMS": 5000,
        "socketTimeoutMS": 10000,
        "maxPoolSize": 5 if IS_SERVERLESS else 50,
    }
    if uri.startswith("mongodb+srv://") or "tls=true" in uri.lower():
        kwargs["tlsCAFile"] = certifi.where()
    return kwargs


def _ensure_client() -> AsyncIOMotorDatabase:
    """Create or refresh the Motor client tied to the current running event loop."""
    settings = get_settings()
    current_loop: Optional[asyncio.AbstractEventLoop] = None
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    needs_new = (
        mongo.client is None
        or mongo.db is None
        or (current_loop is not None and mongo.loop is not current_loop)
    )
    if needs_new:
        if mongo.client is not None:
            try:
                mongo.client.close()
            except Exception:
                pass
        logger.info("Initializing MongoDB client for database '%s'", settings.mongodb_db_name)
        mongo.client = AsyncIOMotorClient(
            settings.mongodb_uri,
            **_client_kwargs(settings.mongodb_uri),
        )
        mongo.db = mongo.client[settings.mongodb_db_name]
        mongo.loop = current_loop
    return mongo.db


async def connect_to_mongo() -> AsyncIOMotorDatabase:
    """Connect to MongoDB Atlas. Skips blocking index creation in serverless runtimes."""
    db = _ensure_client()
    if not IS_SERVERLESS and not mongo.indexes_ready:
        try:
            await ensure_indexes(db)
            mongo.indexes_ready = True
        except Exception as exc:
            logger.warning("Index creation skipped on startup: %s", exc)
    return db


async def close_mongo_connection() -> None:
    if IS_SERVERLESS:
        return
    if mongo.client is not None:
        mongo.client.close()
        mongo.client = None
        mongo.db = None
        mongo.loop = None
        mongo.indexes_ready = False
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
    """FastAPI dependency returning a Motor handle bound to the active event loop."""
    return _ensure_client()
