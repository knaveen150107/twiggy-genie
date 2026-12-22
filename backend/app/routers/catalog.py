"""Restaurant search, filters, menu retrieval, and dish lookup routes."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db import DISHES_COL, RESTAURANTS_COL, get_database
from app.models import normalize_allergens, normalize_diet
from app.schemas import (
    DishResponse,
    MenuResponse,
    RestaurantListResponse,
    RestaurantResponse,
)
from app.services.eta import calculate_eta, resolve_user_coords

router = APIRouter(tags=["catalog"])


def _serialize_restaurant(
    doc: Dict[str, Any],
    user_coords: Optional[tuple[float, float]] = None,
    avg_prep_minutes: int = 20,
) -> RestaurantResponse:
    distance_km = None
    eta_minutes = None
    if user_coords is not None:
        eta = calculate_eta(
            prep_minutes=avg_prep_minutes,
            restaurant_lat=float(doc["lat"]),
            restaurant_lng=float(doc["lng"]),
            user_lat=user_coords[0],
            user_lng=user_coords[1],
        )
        distance_km = eta.distance_km
        eta_minutes = eta.total_eta_minutes

    return RestaurantResponse(
        id=str(doc["_id"]),
        name=doc["name"],
        city=doc["city"],
        cuisine=doc["cuisine"],
        description=doc["description"],
        lat=float(doc["lat"]),
        lng=float(doc["lng"]),
        rating=float(doc["rating"]),
        open_hours=doc["open_hours"],
        is_open=bool(doc["is_open"]),
        price_band=int(doc["price_band"]),
        distance_km=distance_km,
        eta_minutes=eta_minutes,
    )


def _serialize_dish(
    doc: Dict[str, Any],
    restaurant: Optional[Dict[str, Any]] = None,
    user_coords: Optional[tuple[float, float]] = None,
) -> DishResponse:
    eta_minutes = None
    if restaurant is not None and user_coords is not None:
        eta = calculate_eta(
            prep_minutes=int(doc["prep_minutes"]),
            restaurant_lat=float(restaurant["lat"]),
            restaurant_lng=float(restaurant["lng"]),
            user_lat=user_coords[0],
            user_lng=user_coords[1],
        )
        eta_minutes = eta.total_eta_minutes

    return DishResponse(
        id=str(doc["_id"]),
        restaurant_id=doc["restaurant_id"],
        name=doc["name"],
        veg_type=doc["veg_type"],
        jain_friendly=bool(doc["jain_friendly"]),
        spice_level=int(doc["spice_level"]),
        allergens=list(doc.get("allergens", [])),
        price=int(doc["price"]),
        prep_minutes=int(doc["prep_minutes"]),
        rating=float(doc["rating"]),
        eta_minutes=eta_minutes,
    )


@router.get("/api/restaurants", response_model=RestaurantListResponse)
async def search_restaurants(
    q: Optional[str] = Query(default=None, description="Search by restaurant name or cuisine"),
    city: Optional[str] = Query(default=None),
    cuisine: Optional[str] = Query(default=None),
    min_rating: Optional[float] = Query(default=None, ge=0, le=5),
    max_price_band: Optional[int] = Query(default=None, ge=1, le=4),
    is_open: Optional[bool] = Query(default=None),
    max_eta_minutes: Optional[int] = Query(default=None, ge=1),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> RestaurantListResponse:
    query: Dict[str, Any] = {}
    if city:
        query["city"] = {"$regex": f"^{re.escape(city.strip())}$", "$options": "i"}
    if cuisine:
        query["cuisine"] = {"$regex": re.escape(cuisine.strip()), "$options": "i"}
    if min_rating is not None:
        query["rating"] = {"$gte": min_rating}
    if max_price_band is not None:
        query["price_band"] = {"$lte": max_price_band}
    if is_open is not None:
        query["is_open"] = is_open
    if q:
        pattern = re.escape(q.strip())
        query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"cuisine": {"$regex": pattern, "$options": "i"}},
            {"description": {"$regex": pattern, "$options": "i"}},
        ]

    cursor = db[RESTAURANTS_COL].find(query).sort("rating", -1)
    docs = await cursor.to_list(length=200)

    user_coords = resolve_user_coords(city=city, lat=lat, lng=lng)
    items: List[RestaurantResponse] = []
    for doc in docs:
        r = _serialize_restaurant(doc, user_coords=user_coords or resolve_user_coords(doc["city"], lat, lng))
        if max_eta_minutes is not None and r.eta_minutes is not None and r.eta_minutes > max_eta_minutes:
            continue
        items.append(r)
        if len(items) >= limit:
            break

    return RestaurantListResponse(count=len(items), items=items)


@router.get("/api/restaurants/{restaurant_id}", response_model=RestaurantResponse)
async def get_restaurant(
    restaurant_id: str,
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> RestaurantResponse:
    doc = await db[RESTAURANTS_COL].find_one({"_id": restaurant_id})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Restaurant '{restaurant_id}' not found",
        )
    user_coords = resolve_user_coords(doc["city"], lat, lng)
    return _serialize_restaurant(doc, user_coords=user_coords)


@router.get("/api/restaurants/{restaurant_id}/menu", response_model=MenuResponse)
async def get_menu(
    restaurant_id: str,
    diet: Optional[str] = Query(default=None, description="Filter by diet: veg, jain, egg, nonveg"),
    exclude_allergens: Optional[List[str]] = Query(default=None),
    max_price: Optional[int] = Query(default=None, ge=0),
    min_spice: Optional[int] = Query(default=None, ge=0, le=5),
    max_spice: Optional[int] = Query(default=None, ge=0, le=5),
    max_eta_minutes: Optional[int] = Query(default=None, ge=1),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> MenuResponse:
    restaurant = await db[RESTAURANTS_COL].find_one({"_id": restaurant_id})
    if restaurant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Restaurant '{restaurant_id}' not found",
        )

    dish_query: Dict[str, Any] = {"restaurant_id": restaurant_id}
    if diet:
        try:
            norm_diet = normalize_diet(diet)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        if norm_diet == "jain":
            dish_query["veg_type"] = "veg"
            dish_query["jain_friendly"] = True
        elif norm_diet == "veg":
            dish_query["veg_type"] = "veg"
        elif norm_diet == "egg":
            dish_query["veg_type"] = {"$in": ["veg", "egg"]}

    if exclude_allergens:
        blocked = normalize_allergens(exclude_allergens)
        if blocked:
            dish_query["allergens"] = {"$nin": blocked}

    if max_price is not None:
        dish_query["price"] = {"$lte": max_price}

    if min_spice is not None or max_spice is not None:
        spice_filter: Dict[str, int] = {}
        if min_spice is not None:
            spice_filter["$gte"] = min_spice
        if max_spice is not None:
            spice_filter["$lte"] = max_spice
        dish_query["spice_level"] = spice_filter

    cursor = db[DISHES_COL].find(dish_query).sort("rating", -1)
    dish_docs = await cursor.to_list(length=200)

    user_coords = resolve_user_coords(restaurant["city"], lat, lng)
    dishes: List[DishResponse] = []
    for d in dish_docs:
        serialized = _serialize_dish(d, restaurant=restaurant, user_coords=user_coords)
        if max_eta_minutes is not None and serialized.eta_minutes is not None and serialized.eta_minutes > max_eta_minutes:
            continue
        dishes.append(serialized)

    avg_prep = round(sum(d["prep_minutes"] for d in dish_docs) / len(dish_docs)) if dish_docs else 20
    return MenuResponse(
        restaurant=_serialize_restaurant(restaurant, user_coords=user_coords, avg_prep_minutes=avg_prep),
        dish_count=len(dishes),
        dishes=dishes,
    )


@router.get("/api/dishes/{dish_id}", response_model=DishResponse)
async def get_dish(
    dish_id: str,
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> DishResponse:
    dish = await db[DISHES_COL].find_one({"_id": dish_id})
    if dish is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dish '{dish_id}' not found",
        )
    restaurant = await db[RESTAURANTS_COL].find_one({"_id": dish["restaurant_id"]})
    user_coords = resolve_user_coords(restaurant["city"], lat, lng) if restaurant else None
    return _serialize_dish(dish, restaurant=restaurant, user_coords=user_coords)
