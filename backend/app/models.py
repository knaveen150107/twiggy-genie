"""Domain constants and MongoDB document model helpers."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Dict, Tuple


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class DietType(str, Enum):
    VEG = "veg"
    JAIN = "jain"
    EGG = "egg"
    NONVEG = "nonveg"


class OrderStatus(str, Enum):
    PLACED = "PLACED"
    ACCEPTED = "ACCEPTED"
    PREPARING = "PREPARING"
    OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"


VALID_ORDER_TRANSITIONS: Dict[str, Tuple[str, ...]] = {
    OrderStatus.PLACED.value: (OrderStatus.ACCEPTED.value, OrderStatus.CANCELLED.value),
    OrderStatus.ACCEPTED.value: (OrderStatus.PREPARING.value, OrderStatus.CANCELLED.value),
    OrderStatus.PREPARING.value: (OrderStatus.OUT_FOR_DELIVERY.value,),
    OrderStatus.OUT_FOR_DELIVERY.value: (OrderStatus.DELIVERED.value,),
    OrderStatus.DELIVERED.value: (),
    OrderStatus.CANCELLED.value: (),
}

# Approximate city center coordinates (lat, lng) used when user profile has no lat/lng
CITY_DEFAULT_COORDS: Dict[str, Tuple[float, float]] = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567),
}


def normalize_diet(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip().lower().replace("-", "").replace("_", "").replace(" ", "")
    mapping = {
        "veg": "veg",
        "vegetarian": "veg",
        "jain": "jain",
        "egg": "egg",
        "eggetarian": "egg",
        "nonveg": "nonveg",
        "nonvegetarian": "nonveg",
        "any": "nonveg",
    }
    if cleaned not in mapping:
        raise ValueError(f"Unsupported diet value: {value!r}. Expected one of: veg, jain, egg, nonveg.")
    return mapping[cleaned]


def normalize_allergens(values: list[str] | None) -> list[str]:
    if not values:
        return []
    out: list[str] = []
    seen: set[str] = set()
    for raw in values:
        norm = raw.strip().lower().replace("-", "_").replace(" ", "_")
        if norm.endswith("s") and norm not in {"shellfish"}:
            # e.g. "peanuts" -> "peanut", "tree_nuts" -> "tree_nut"
            singular = norm[:-1]
            if singular in {"peanut", "tree_nut", "egg", "gluten", "soy", "dairy"}:
                norm = singular
        if norm and norm not in seen:
            seen.add(norm)
            out.append(norm)
    return out


def normalize_phone(value: str | None) -> str | None:
    """Normalize a phone number to E.164 format (defaults 10-digit Indian numbers to +91)."""
    if value is None:
        return None
    raw = value.strip()
    if not raw:
        return None
    digits = "".join(ch for ch in raw if ch.isdigit())
    if raw.startswith("+") and 10 <= len(digits) <= 15:
        return f"+{digits}"
    if len(digits) == 10:
        return f"+91{digits}"
    if 11 <= len(digits) <= 15:
        return f"+{digits}"
    raise ValueError(f"Invalid phone number: {value!r}. Enter a 10-digit number or E.164 format (+91...).")
