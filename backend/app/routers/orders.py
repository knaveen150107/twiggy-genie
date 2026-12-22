"""Order preview, placement (confirmation-enforced), tracking, cancellation, and status simulator."""

from __future__ import annotations

import hashlib
import json
from datetime import timedelta
from typing import Any, Dict, List, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, Field

from app.config import get_settings
from app.db import CARTS_COL, CONFIRMATIONS_COL, ORDERS_COL, RESTAURANTS_COL, get_database
from app.models import OrderStatus, VALID_ORDER_TRANSITIONS, utc_now
from app.schemas import EtaBreakdown, OrderItemResponse, OrderResponse
from app.security import get_current_user
from app.services.eta import calculate_eta, resolve_user_coords

router = APIRouter(prefix="/api/orders", tags=["orders"])

CONFIRMATION_TTL_MINUTES = 10


# ---------- Request / Response Schemas ----------


class OrderPreviewResponse(BaseModel):
    confirmation_id: str
    user_id: str
    restaurant_id: str
    restaurant_name: str
    items: List[OrderItemResponse]
    subtotal: int
    delivery_fee: int
    taxes: int
    total: int
    eta: Optional[EtaBreakdown] = None
    requires_high_value_approval: bool
    expires_at: Any


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(min_length=1)
    high_value_approved: bool = Field(
        default=False,
        description="Required when order subtotal/total exceeds the high-value threshold (₹2,000).",
    )


class OrderDetailResponse(OrderResponse):
    delivery_fee: int = 0
    taxes: int = 0
    total: int
    high_value_approved: bool = False
    status_history: List[Dict[str, Any]] = Field(default_factory=list)


class AdvanceOrderRequest(BaseModel):
    target_status: Optional[str] = Field(
        default=None,
        description="Optional explicit next status. If omitted, advances to the next valid lifecycle state.",
    )


# ---------- Helpers ----------


def _compute_cart_hash(cart_doc: Dict[str, Any]) -> str:
    canonical = {
        "restaurant_id": cart_doc.get("restaurant_id"),
        "items": sorted(
            [
                {
                    "dish_id": i["dish_id"],
                    "quantity": int(i["quantity"]),
                    "unit_price": int(i["unit_price"]),
                }
                for i in cart_doc.get("items", [])
            ],
            key=lambda x: x["dish_id"],
        ),
    }
    encoded = json.dumps(canonical, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _calculate_totals(items: List[Dict[str, Any]]) -> tuple[int, int, int, int]:
    subtotal = sum(int(i["unit_price"]) * int(i["quantity"]) for i in items)
    delivery_fee = 0 if subtotal >= 499 else 29
    taxes = round(subtotal * 0.05)
    total = subtotal + delivery_fee + taxes
    return subtotal, delivery_fee, taxes, total


def _serialize_order(doc: Dict[str, Any]) -> OrderDetailResponse:
    return OrderDetailResponse(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        restaurant_id=doc["restaurant_id"],
        restaurant_name=doc["restaurant_name"],
        items=[OrderItemResponse(**item) for item in doc["items"]],
        subtotal=int(doc["subtotal"]),
        delivery_fee=int(doc.get("delivery_fee", 0)),
        taxes=int(doc.get("taxes", 0)),
        total=int(doc.get("total", doc["subtotal"])),
        status=doc["status"],
        eta_minutes=int(doc["eta_minutes"]),
        high_value_approved=bool(doc.get("high_value_approved", False)),
        status_history=list(doc.get("status_history", [])),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def _next_lifecycle_status(current: str) -> Optional[str]:
    linear_next = {
        OrderStatus.PLACED.value: OrderStatus.ACCEPTED.value,
        OrderStatus.ACCEPTED.value: OrderStatus.PREPARING.value,
        OrderStatus.PREPARING.value: OrderStatus.OUT_FOR_DELIVERY.value,
        OrderStatus.OUT_FOR_DELIVERY.value: OrderStatus.DELIVERED.value,
    }
    return linear_next.get(current)


# ---------- Routes ----------


@router.post("/preview", response_model=OrderPreviewResponse)
async def preview_order(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OrderPreviewResponse:
    """Create a short-lived, user-bound, cart-bound confirmation ID before placing an order."""
    settings = get_settings()
    user_id = str(current_user["_id"])

    cart_doc = await db[CARTS_COL].find_one({"user_id": user_id})
    if not cart_doc or not cart_doc.get("items"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot preview an empty cart",
        )

    restaurant = await db[RESTAURANTS_COL].find_one({"_id": cart_doc["restaurant_id"]})
    if restaurant is None or not restaurant.get("is_open", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Restaurant is currently closed and cannot accept orders",
        )

    items_raw = list(cart_doc["items"])
    subtotal, delivery_fee, taxes, total = _calculate_totals(items_raw)
    max_prep = max(int(i.get("prep_minutes", 15)) for i in items_raw)

    profile = current_user.get("profile", {}) or {}
    user_coords = resolve_user_coords(
        city=profile.get("city") or restaurant["city"],
        lat=profile.get("lat"),
        lng=profile.get("lng"),
    )
    eta = (
        calculate_eta(
            prep_minutes=max_prep,
            restaurant_lat=float(restaurant["lat"]),
            restaurant_lng=float(restaurant["lng"]),
            user_lat=user_coords[0],
            user_lng=user_coords[1],
        )
        if user_coords
        else None
    )

    now = utc_now()
    expires_at = now + timedelta(minutes=CONFIRMATION_TTL_MINUTES)
    confirmation_id = f"CFM-{uuid4().hex[:12].upper()}"
    cart_hash = _compute_cart_hash(cart_doc)
    requires_high_value = total > settings.high_value_order_threshold

    order_items = [
        OrderItemResponse(
            dish_id=i["dish_id"],
            name=i["name"],
            unit_price=int(i["unit_price"]),
            quantity=int(i["quantity"]),
            line_total=int(i["unit_price"]) * int(i["quantity"]),
        )
        for i in items_raw
    ]

    await db[CONFIRMATIONS_COL].insert_one(
        {
            "_id": confirmation_id,
            "user_id": user_id,
            "restaurant_id": str(restaurant["_id"]),
            "restaurant_name": restaurant["name"],
            "cart_hash": cart_hash,
            "items": [item.model_dump() for item in order_items],
            "subtotal": subtotal,
            "delivery_fee": delivery_fee,
            "taxes": taxes,
            "total": total,
            "eta_minutes": eta.total_eta_minutes if eta else max_prep + 15,
            "requires_high_value_approval": requires_high_value,
            "used": False,
            "created_at": now,
            "expires_at": expires_at,
        }
    )

    return OrderPreviewResponse(
        confirmation_id=confirmation_id,
        user_id=user_id,
        restaurant_id=str(restaurant["_id"]),
        restaurant_name=restaurant["name"],
        items=order_items,
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        taxes=taxes,
        total=total,
        eta=eta,
        requires_high_value_approval=requires_high_value,
        expires_at=expires_at,
    )


@router.post("", response_model=OrderDetailResponse, status_code=status.HTTP_201_CREATED)
async def place_order(
    payload: PlaceOrderRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OrderDetailResponse:
    """Place an order using a valid, unexpired, unused, user-bound confirmation ID."""
    user_id = str(current_user["_id"])
    cfm = await db[CONFIRMATIONS_COL].find_one({"_id": payload.confirmation_id})
    if cfm is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid confirmation ID",
        )

    if cfm.get("user_id") != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Confirmation ID does not belong to the authenticated user",
        )

    if cfm.get("used", False):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Confirmation ID has already been used",
        )

    now = utc_now()
    expires_at = cfm["expires_at"]
    if expires_at.tzinfo is None:
        # Handle naive datetimes returned by mock backends
        from datetime import timezone
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Confirmation ID has expired; please preview your order again",
        )

    cart_doc = await db[CARTS_COL].find_one({"user_id": user_id})
    if not cart_doc or not cart_doc.get("items"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cart is empty; please preview your order again",
        )

    if _compute_cart_hash(cart_doc) != cfm.get("cart_hash"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cart changed after preview; confirmation ID is invalidated. Please preview again.",
        )

    restaurant = await db[RESTAURANTS_COL].find_one({"_id": cfm["restaurant_id"]})
    if restaurant is None or not restaurant.get("is_open", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Restaurant is currently closed and cannot accept new orders",
        )

    if cfm.get("requires_high_value_approval") and not payload.high_value_approved:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="High-value order above ₹2,000 requires explicit high_value_approved=true confirmation",
        )

    # Mark confirmation used
    await db[CONFIRMATIONS_COL].update_one(
        {"_id": payload.confirmation_id, "used": False},
        {"$set": {"used": True, "used_at": now}},
    )

    order_id = f"ORD-{uuid4().hex[:10].upper()}"
    order_doc: Dict[str, Any] = {
        "_id": order_id,
        "user_id": user_id,
        "restaurant_id": cfm["restaurant_id"],
        "restaurant_name": cfm["restaurant_name"],
        "items": cfm["items"],
        "subtotal": int(cfm["subtotal"]),
        "delivery_fee": int(cfm["delivery_fee"]),
        "taxes": int(cfm["taxes"]),
        "total": int(cfm["total"]),
        "status": OrderStatus.PLACED.value,
        "eta_minutes": int(cfm["eta_minutes"]),
        "high_value_approved": bool(payload.high_value_approved),
        "confirmation_id": payload.confirmation_id,
        "status_history": [{"status": OrderStatus.PLACED.value, "timestamp": now}],
        "created_at": now,
        "updated_at": now,
    }
    await db[ORDERS_COL].insert_one(order_doc)

    # Clear user's cart after successful placement
    await db[CARTS_COL].update_one(
        {"user_id": user_id},
        {"$set": {"restaurant_id": None, "restaurant_name": None, "items": [], "updated_at": now}},
    )

    return _serialize_order(order_doc)


@router.get("", response_model=List[OrderDetailResponse])
async def list_orders(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> List[OrderDetailResponse]:
    user_id = str(current_user["_id"])
    cursor = db[ORDERS_COL].find({"user_id": user_id}).sort("created_at", -1)
    docs = await cursor.to_list(length=100)
    return [_serialize_order(d) for d in docs]


@router.get("/{order_id}", response_model=OrderDetailResponse)
async def track_order(
    order_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OrderDetailResponse:
    user_id = str(current_user["_id"])
    doc = await db[ORDERS_COL].find_one({"_id": order_id, "user_id": user_id})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Order '{order_id}' not found",
        )
    return _serialize_order(doc)


@router.post("/{order_id}/advance", response_model=OrderDetailResponse)
async def advance_order_status(
    order_id: str,
    payload: AdvanceOrderRequest = AdvanceOrderRequest(),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OrderDetailResponse:
    """Order-status simulator: advance an order through valid lifecycle transitions."""
    user_id = str(current_user["_id"])
    doc = await db[ORDERS_COL].find_one({"_id": order_id, "user_id": user_id})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Order '{order_id}' not found",
        )

    current_status = doc["status"]
    allowed = VALID_ORDER_TRANSITIONS.get(current_status, ())
    next_status = payload.target_status or _next_lifecycle_status(current_status)

    if not next_status or next_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid order transition: {current_status} -> {next_status}. Allowed: {list(allowed)}",
        )

    now = utc_now()
    history = list(doc.get("status_history", []))
    history.append({"status": next_status, "timestamp": now})

    await db[ORDERS_COL].update_one(
        {"_id": order_id, "user_id": user_id},
        {"$set": {"status": next_status, "status_history": history, "updated_at": now}},
    )
    updated = {**doc, "status": next_status, "status_history": history, "updated_at": now}
    return _serialize_order(updated)


@router.post("/{order_id}/cancel", response_model=OrderDetailResponse)
async def cancel_order(
    order_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OrderDetailResponse:
    """Cancel an eligible order (only valid in PLACED or ACCEPTED states)."""
    user_id = str(current_user["_id"])
    doc = await db[ORDERS_COL].find_one({"_id": order_id, "user_id": user_id})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Order '{order_id}' not found",
        )

    current_status = doc["status"]
    allowed = VALID_ORDER_TRANSITIONS.get(current_status, ())
    if OrderStatus.CANCELLED.value not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Order in status '{current_status}' can no longer be cancelled",
        )

    now = utc_now()
    history = list(doc.get("status_history", []))
    history.append({"status": OrderStatus.CANCELLED.value, "timestamp": now})

    await db[ORDERS_COL].update_one(
        {"_id": order_id, "user_id": user_id},
        {"$set": {"status": OrderStatus.CANCELLED.value, "status_history": history, "updated_at": now}},
    )
    updated = {**doc, "status": OrderStatus.CANCELLED.value, "status_history": history, "updated_at": now}
    return _serialize_order(updated)
