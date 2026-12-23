"""Pydantic v2 request and response schemas for the Day 1 Commerce API."""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models import normalize_allergens, normalize_diet, normalize_phone


# ---------- Auth & Profile ----------


class UserProfile(BaseModel):
    diet: Optional[str] = Field(default=None, description="veg, jain, egg, or nonveg")
    allergens: List[str] = Field(default_factory=list)
    city: Optional[str] = Field(default=None)
    budget: Optional[int] = Field(default=None, ge=0)
    spice_preference: Optional[int] = Field(default=None, ge=0, le=5)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("diet", mode="before")
    @classmethod
    def _clean_diet(cls, v: Optional[str]) -> Optional[str]:
        return normalize_diet(v)

    @field_validator("allergens", mode="before")
    @classmethod
    def _clean_allergens(cls, v: Optional[List[str]]) -> List[str]:
        return normalize_allergens(v)


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=20)
    profile: UserProfile = Field(default_factory=UserProfile)

    @field_validator("phone", mode="before")
    @classmethod
    def _clean_phone(cls, v: Optional[str]) -> Optional[str]:
        return normalize_phone(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    phone: Optional[str] = None
    name: str
    is_eval: bool = False
    profile: UserProfile
    created_at: datetime


class AuthResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user: UserResponse


class EvalTokenRequest(BaseModel):
    diet: Optional[str] = Field(default=None, description="veg, jain, egg, or nonveg")
    allergens: List[str] = Field(default_factory=list)
    city: Optional[str] = Field(default="Bengaluru")
    budget: Optional[int] = Field(default=None, ge=0)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("diet", mode="before")
    @classmethod
    def _clean_diet(cls, v: Optional[str]) -> Optional[str]:
        return normalize_diet(v)

    @field_validator("allergens", mode="before")
    @classmethod
    def _clean_allergens(cls, v: Optional[List[str]]) -> List[str]:
        return normalize_allergens(v)


class EvalTokenResponse(BaseModel):
    """Exact response shape required by the project specification."""

    token: str


class OtpRequestPayload(BaseModel):
    email: EmailStr


class OtpRequestResponse(BaseModel):
    message: str
    email: str
    expires_in_seconds: int
    dev_otp: Optional[str] = Field(
        default=None,
        description="Returned only when APP_ENV=development and real email delivery did not complete.",
    )


class OtpVerifyPayload(BaseModel):
    email: EmailStr
    otp: str = Field(pattern=r"^\d{6}$", description="6-digit numeric OTP code")


class OtpResetPasswordPayload(BaseModel):
    email: EmailStr
    otp: str = Field(pattern=r"^\d{6}$", description="6-digit numeric OTP code")
    new_password: str = Field(min_length=6, max_length=128)


# ---------- Catalog ----------


class EtaBreakdown(BaseModel):
    prep_minutes: int
    travel_minutes: int
    handoff_minutes: int
    total_eta_minutes: int
    distance_km: float


class DishResponse(BaseModel):
    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: List[str]
    price: int
    prep_minutes: int
    rating: float
    eta_minutes: Optional[int] = None


class RestaurantResponse(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    distance_km: Optional[float] = None
    eta_minutes: Optional[int] = None


class RestaurantListResponse(BaseModel):
    count: int
    items: List[RestaurantResponse]


class MenuResponse(BaseModel):
    restaurant: RestaurantResponse
    dish_count: int
    dishes: List[DishResponse]


# ---------- Cart ----------


class CartItemRequest(BaseModel):
    dish_id: str = Field(min_length=1)
    quantity: int = Field(ge=1, le=20)


class CartItemUpdateRequest(BaseModel):
    quantity: int = Field(ge=0, le=20, description="Set to 0 to remove the item")


class CartItemResponse(BaseModel):
    dish_id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: List[str]
    unit_price: int
    prep_minutes: int
    quantity: int
    line_total: int


class CartResponse(BaseModel):
    user_id: str
    restaurant_id: Optional[str] = None
    restaurant_name: Optional[str] = None
    items: List[CartItemResponse] = Field(default_factory=list)
    item_count: int = 0
    subtotal: int = 0
    eta: Optional[EtaBreakdown] = None
    requires_high_value_approval: bool = False
    updated_at: Optional[datetime] = None


# ---------- Order (schema prepared for Day 2) ----------


class OrderItemResponse(BaseModel):
    dish_id: str
    name: str
    unit_price: int
    quantity: int
    line_total: int


class OrderResponse(BaseModel):
    id: str
    user_id: str
    restaurant_id: str
    restaurant_name: str
    items: List[OrderItemResponse]
    subtotal: int
    status: str
    eta_minutes: int
    created_at: datetime
    updated_at: datetime
