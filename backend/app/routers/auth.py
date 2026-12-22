"""Authentication, user profile, and evaluation-token routes."""

from __future__ import annotations

from typing import Any, Dict
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.db import USERS_COL, get_database
from app.models import utc_now
from app.schemas import (
    AuthResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    RegisterRequest,
    UserProfile,
    UserResponse,
)
from app.security import (
    create_access_token,
    get_current_user,
    hash_password,
    serialize_user,
    verify_password,
)

router = APIRouter(tags=["auth"])


@router.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AuthResponse:
    email = payload.email.lower().strip()
    existing = await db[USERS_COL].find_one({"email": email})
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user_id = f"U-{uuid4().hex[:12]}"
    now = utc_now()
    user_doc: Dict[str, Any] = {
        "_id": user_id,
        "email": email,
        "name": payload.name.strip(),
        "password_hash": hash_password(payload.password),
        "is_eval": False,
        "profile": payload.profile.model_dump(),
        "created_at": now,
    }
    try:
        await db[USERS_COL].insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        ) from exc

    token = create_access_token(user_id, {"email": email, "is_eval": False})
    return AuthResponse(token=token, user=UserResponse(**serialize_user(user_doc)))


@router.post("/api/auth/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AuthResponse:
    email = payload.email.lower().strip()
    user_doc = await db[USERS_COL].find_one({"email": email})
    if user_doc is None or not verify_password(payload.password, user_doc.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(str(user_doc["_id"]), {"email": email, "is_eval": bool(user_doc.get("is_eval"))})
    return AuthResponse(token=token, user=UserResponse(**serialize_user(user_doc)))


@router.get("/api/auth/me", response_model=UserResponse)
async def get_me(current_user: Dict[str, Any] = Depends(get_current_user)) -> UserResponse:
    return UserResponse(**serialize_user(current_user))


@router.patch("/api/auth/me/profile", response_model=UserResponse)
async def update_profile(
    profile: UserProfile,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> UserResponse:
    profile_data = profile.model_dump()
    await db[USERS_COL].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"profile": profile_data}},
    )
    updated = {**current_user, "profile": profile_data}
    return UserResponse(**serialize_user(updated))


@router.post("/api/eval/token", response_model=EvalTokenResponse, status_code=status.HTTP_200_OK)
async def create_eval_token(
    payload: EvalTokenRequest,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> EvalTokenResponse:
    """Create a fresh evaluation user from the given profile and return {"token": "..."}."""
    suffix = uuid4().hex[:12]
    user_id = f"EVAL-{suffix}"
    email = f"eval-{suffix}@twiggy-genie.local"
    now = utc_now()

    profile = UserProfile(
        diet=payload.diet,
        allergens=payload.allergens,
        city=payload.city,
        budget=payload.budget,
        lat=payload.lat,
        lng=payload.lng,
    )
    user_doc: Dict[str, Any] = {
        "_id": user_id,
        "email": email,
        "name": f"Eval User {suffix[:6]}",
        "password_hash": "",
        "is_eval": True,
        "profile": profile.model_dump(),
        "created_at": now,
    }
    await db[USERS_COL].insert_one(user_doc)

    token = create_access_token(user_id, {"email": email, "is_eval": True})
    return EvalTokenResponse(token=token)
