"""ETA calculation using Haversine distance + prep time + handoff buffer."""

from __future__ import annotations

import math
from typing import Optional, Tuple

from app.config import get_settings
from app.models import CITY_DEFAULT_COORDS
from app.schemas import EtaBreakdown

EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two lat/lng coordinates in kilometres."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_KM * c


def resolve_user_coords(
    city: Optional[str],
    lat: Optional[float] = None,
    lng: Optional[float] = None,
) -> Optional[Tuple[float, float]]:
    if lat is not None and lng is not None:
        return (lat, lng)
    if city:
        return CITY_DEFAULT_COORDS.get(city)
    return None


def calculate_eta(
    prep_minutes: int,
    restaurant_lat: float,
    restaurant_lng: float,
    user_lat: float,
    user_lng: float,
) -> EtaBreakdown:
    settings = get_settings()
    distance = round(haversine_km(restaurant_lat, restaurant_lng, user_lat, user_lng), 2)
    speed_kmh = max(settings.delivery_speed_kmh, 1.0)
    travel_minutes = max(1, math.ceil((distance / speed_kmh) * 60.0))
    handoff_minutes = settings.delivery_handoff_minutes
    total = int(prep_minutes) + travel_minutes + handoff_minutes
    return EtaBreakdown(
        prep_minutes=int(prep_minutes),
        travel_minutes=travel_minutes,
        handoff_minutes=handoff_minutes,
        total_eta_minutes=total,
        distance_km=distance,
    )
