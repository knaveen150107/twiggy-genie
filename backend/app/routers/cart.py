"""Authenticated, per-user isolated cart routes with backend safety guardrails."""

from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.db import CARTS_COL, DISHES_COL, RESTAURANTS_COL, get_database
from app.models import utc_now
from app.schemas import (
    CartItemRequest,
    CartItemResponse,
    CartItemUpdateRequest,
    CartResponse,
)
from app.security import get_current_user
from app.services.eta import calculate_eta, resolve_user_coords
from app.services.guardrails import validate_cart_addition

router = APIRouter(prefix="/api/cart", tags=["cart"])


async def _build_cart_response(
    db: AsyncIOMotorDatabase,
    user: Dict[str, Any],
    cart_doc: Dict[str, Any] | None,
) -> CartResponse:
    settings = get_settings()
    user_id = str(user["_id"])

    if not cart_doc or not cart_doc.get("items"):
        return CartResponse(user_id=user_id, items=[], item_count=0, subtotal=0)

    items: List[CartItemResponse] = []
    subtotal = 0
    item_count = 0
    max_prep = 0
    for item in cart_doc["items"]:
        line_total = int(item["unit_price"]) * int(item["quantity"])
        subtotal += line_total
        item_count += int(item["quantity"])
        max_prep = max(max_prep, int(item.get("prep_minutes", 15)))
        items.append(
            CartItemResponse(
                dish_id=item["dish_id"],
                restaurant_id=item["restaurant_id"],
                name=item["name"],
                veg_type=item["veg_type"],
                jain_friendly=bool(item.get("jain_friendly", False)),
                spice_level=int(item.get("spice_level", 0)),
                allergens=list(item.get("allergens", [])),
                unit_price=int(item["unit_price"]),
                prep_minutes=int(item.get("prep_minutes", 15)),
                quantity=int(item["quantity"]),
                line_total=line_total,
            )
        )

    restaurant_id = cart_doc.get("restaurant_id")
    restaurant = await db[RESTAURANTS_COL].find_one({"_id": restaurant_id}) if restaurant_id else None
    eta = None
    if restaurant is not None:
        profile = user.get("profile", {}) or {}
        user_coords = resolve_user_coords(
            city=profile.get("city") or restaurant["city"],
            lat=profile.get("lat"),
            lng=profile.get("lng"),
        )
        if user_coords is not None:
            eta = calculate_eta(
                prep_minutes=max_prep,
                restaurant_lat=float(restaurant["lat"]),
                restaurant_lng=float(restaurant["lng"]),
                user_lat=user_coords[0],
                user_lng=user_coords[1],
            )

    return CartResponse(
        user_id=user_id,
        restaurant_id=restaurant_id,
        restaurant_name=restaurant["name"] if restaurant else cart_doc.get("restaurant_name"),
        items=items,
        item_count=item_count,
        subtotal=subtotal,
        eta=eta,
        requires_high_value_approval=subtotal > settings.high_value_order_threshold,
        updated_at=cart_doc.get("updated_at"),
    )


@router.get("", response_model=CartResponse)
async def get_cart(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    cart_doc = await db[CARTS_COL].find_one({"user_id": str(current_user["_id"])})
    return await _build_cart_response(db, current_user, cart_doc)


@router.post("/items", response_model=CartResponse)
async def add_cart_item(
    payload: CartItemRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    user_id = str(current_user["_id"])
    dish = await db[DISHES_COL].find_one({"_id": payload.dish_id})
    if dish is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dish '{payload.dish_id}' not found",
        )

    restaurant = await db[RESTAURANTS_COL].find_one({"_id": dish["restaurant_id"]})
    if restaurant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Restaurant '{dish['restaurant_id']}' not found",
        )

    existing_cart = await db[CARTS_COL].find_one({"user_id": user_id})
    existing_items: List[Dict[str, Any]] = list(existing_cart.get("items", [])) if existing_cart else []
    existing_rest_id = existing_cart.get("restaurant_id") if existing_items else None

    errors = validate_cart_addition(
        restaurant=restaurant,
        dish=dish,
        user_profile=current_user.get("profile", {}) or {},
        quantity=payload.quantity,
        existing_restaurant_id=existing_rest_id,
    )
    if errors:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"message": "Cart guardrail check failed", "errors": errors},
        )

    found = False
    for item in existing_items:
        if item["dish_id"] == dish["_id"]:
            new_qty = int(item["quantity"]) + payload.quantity
            if new_qty > 20:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"message": "Quantity limit exceeded", "errors": ["Maximum quantity per dish is 20."]},
                )
            item["quantity"] = new_qty
            found = True
            break

    if not found:
        existing_items.append(
            {
                "dish_id": str(dish["_id"]),
                "restaurant_id": str(restaurant["_id"]),
                "name": dish["name"],
                "veg_type": dish["veg_type"],
                "jain_friendly": bool(dish["jain_friendly"]),
                "spice_level": int(dish["spice_level"]),
                "allergens": list(dish.get("allergens", [])),
                "unit_price": int(dish["price"]),
                "prep_minutes": int(dish["prep_minutes"]),
                "quantity": payload.quantity,
            }
        )

    now = utc_now()
    cart_doc = {
        "user_id": user_id,
        "restaurant_id": str(restaurant["_id"]),
        "restaurant_name": restaurant["name"],
        "items": existing_items,
        "updated_at": now,
    }
    await db[CARTS_COL].update_one(
        {"user_id": user_id},
        {"$set": cart_doc},
        upsert=True,
    )
    return await _build_cart_response(db, current_user, cart_doc)


@router.patch("/items/{dish_id}", response_model=CartResponse)
async def update_cart_item(
    dish_id: str,
    payload: CartItemUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    user_id = str(current_user["_id"])
    cart_doc = await db[CARTS_COL].find_one({"user_id": user_id})
    if not cart_doc or not cart_doc.get("items"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dish '{dish_id}' is not in your cart",
        )

    items: List[Dict[str, Any]] = list(cart_doc["items"])
    matched = False
    new_items: List[Dict[str, Any]] = []
    for item in items:
        if item["dish_id"] == dish_id:
            matched = True
            if payload.quantity > 0:
                item["quantity"] = payload.quantity
                new_items.append(item)
        else:
            new_items.append(item)

    if not matched:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dish '{dish_id}' is not in your cart",
        )

    now = utc_now()
    updated_cart = {
        "user_id": user_id,
        "restaurant_id": cart_doc["restaurant_id"] if new_items else None,
        "restaurant_name": cart_doc.get("restaurant_name") if new_items else None,
        "items": new_items,
        "updated_at": now,
    }
    await db[CARTS_COL].update_one(
        {"user_id": user_id},
        {"$set": updated_cart},
        upsert=True,
    )
    return await _build_cart_response(db, current_user, updated_cart)


@router.delete("/items/{dish_id}", response_model=CartResponse)
async def remove_cart_item(
    dish_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    return await update_cart_item(
        dish_id=dish_id,
        payload=CartItemUpdateRequest(quantity=0),
        current_user=current_user,
        db=db,
    )


@router.delete("", response_model=CartResponse)
async def clear_cart(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> CartResponse:
    user_id = str(current_user["_id"])
    now = utc_now()
    empty_cart = {
        "user_id": user_id,
        "restaurant_id": None,
        "restaurant_name": None,
        "items": [],
        "updated_at": now,
    }
    await db[CARTS_COL].update_one(
        {"user_id": user_id},
        {"$set": empty_cart},
        upsert=True,
    )
    return await _build_cart_response(db, current_user, empty_cart)
