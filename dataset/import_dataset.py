"""Repeatable (idempotent) MongoDB Atlas dataset import script for Twiggy Genie.

Usage:
    cd /home/naveen/Desktop/Projects/twiggy-genie
    python3 dataset/import_dataset.py
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

from pymongo import UpdateOne

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
DATA_DIR = ROOT_DIR / "dataset" / "twiggy_genie_v1"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db import (  # noqa: E402
    DISHES_COL,
    RESTAURANTS_COL,
    close_mongo_connection,
    connect_to_mongo,
)


def load_json(path: Path) -> List[Dict[str, Any]]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def build_restaurant_doc(raw: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "_id": raw["id"],
        "id": raw["id"],
        "name": raw["name"],
        "city": raw["city"],
        "cuisine": raw["cuisine"],
        "description": raw["description"],
        "lat": float(raw["lat"]),
        "lng": float(raw["lng"]),
        "rating": float(raw["rating"]),
        "open_hours": raw["open_hours"],
        "is_open": bool(raw["is_open"]),
        "price_band": int(raw["price_band"]),
    }


def build_dish_doc(raw: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "_id": raw["id"],
        "id": raw["id"],
        "restaurant_id": raw["restaurant_id"],
        "name": raw["name"],
        "veg_type": str(raw["veg_type"]).lower(),
        "jain_friendly": bool(raw["jain_friendly"]),
        "spice_level": int(raw["spice_level"]),
        "allergens": [str(a).lower() for a in raw.get("allergens", [])],
        "price": int(raw["price"]),
        "prep_minutes": int(raw["prep_minutes"]),
        "rating": float(raw["rating"]),
    }


async def import_into_db(db: Any, data_dir: Path = DATA_DIR) -> Dict[str, int]:
    """Upsert all restaurants and dishes idempotently and verify counts/relationships."""
    restaurants_raw = load_json(data_dir / "restaurants.json")
    dishes_raw = load_json(data_dir / "dishes.json")

    rest_ids = {r["id"] for r in restaurants_raw}
    orphans = [d["id"] for d in dishes_raw if d["restaurant_id"] not in rest_ids]
    if orphans:
        raise ValueError(f"Found {len(orphans)} orphan dish(es) referencing missing restaurants: {orphans[:5]}")

    rest_ops = [
        UpdateOne({"_id": r["id"]}, {"$set": build_restaurant_doc(r)}, upsert=True)
        for r in restaurants_raw
    ]
    dish_ops = [
        UpdateOne({"_id": d["id"]}, {"$set": build_dish_doc(d)}, upsert=True)
        for d in dishes_raw
    ]

    if rest_ops:
        try:
            await db[RESTAURANTS_COL].bulk_write(rest_ops, ordered=False)
        except TypeError:
            # Compatibility fallback for older mongomock versions with pymongo >= 4.11
            for r in restaurants_raw:
                await db[RESTAURANTS_COL].update_one(
                    {"_id": r["id"]}, {"$set": build_restaurant_doc(r)}, upsert=True
                )
    if dish_ops:
        try:
            await db[DISHES_COL].bulk_write(dish_ops, ordered=False)
        except TypeError:
            for d in dishes_raw:
                await db[DISHES_COL].update_one(
                    {"_id": d["id"]}, {"$set": build_dish_doc(d)}, upsert=True
                )

    rest_count = await db[RESTAURANTS_COL].count_documents({})
    dish_count = await db[DISHES_COL].count_documents({})
    open_count = await db[RESTAURANTS_COL].count_documents({"is_open": True})
    closed_count = await db[RESTAURANTS_COL].count_documents({"is_open": False})

    return {
        "restaurants_loaded": len(restaurants_raw),
        "dishes_loaded": len(dishes_raw),
        "restaurants_in_db": rest_count,
        "dishes_in_db": dish_count,
        "open_restaurants": open_count,
        "closed_restaurants": closed_count,
    }


async def main() -> None:
    db = await connect_to_mongo()
    try:
        stats = await import_into_db(db)
        print("Dataset import completed successfully:")
        for key, value in stats.items():
            print(f"  {key}: {value}")
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    asyncio.run(main())
