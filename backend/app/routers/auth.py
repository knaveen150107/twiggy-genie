"""Authentication, user profile, and evaluation-token routes."""

from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
from datetime import timedelta, timezone
from typing import Any, Dict
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.config import get_settings
from app.db import OTPS_COL, USERS_COL, get_database
from app.models import utc_now
from app.schemas import (
    AuthResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    OtpRequestPayload,
    OtpRequestResponse,
    OtpResetPasswordPayload,
    OtpVerifyPayload,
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
from app.services.email import send_otp_email

logger = logging.getLogger(__name__)
router = APIRouter(tags=["auth"])

OTP_TTL_MINUTES = 5
OTP_MAX_ATTEMPTS = 5


def _hash_otp(target: str, otp: str) -> str:
    secret = get_settings().jwt_secret.encode("utf-8")
    msg = f"{target}:{otp}".encode("utf-8")
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()


@router.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AuthResponse:
    email = payload.email.lower().strip()
    phone = payload.phone
    existing = await db[USERS_COL].find_one({"email": email})
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    if phone:
        existing_phone = await db[USERS_COL].find_one({"phone": phone})
        if existing_phone is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this phone number already exists",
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
    if phone:
        user_doc["phone"] = phone
    try:
        await db[USERS_COL].insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or phone number already exists",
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


@router.post("/api/auth/otp/request", response_model=OtpRequestResponse)
async def request_otp(
    payload: OtpRequestPayload,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> OtpRequestResponse:
    """Generate and send a hashed 6-digit OTP (5-min expiry) to a registered email address."""
    settings = get_settings()
    email = str(payload.email).lower().strip()
    existing_user = await db[USERS_COL].find_one({"email": email})
    if existing_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account registered with this email address. Please register first.",
        )

    otp = f"{secrets.randbelow(1_000_000):06d}"
    now = utc_now()
    expires_at = now + timedelta(minutes=OTP_TTL_MINUTES)

    await db[OTPS_COL].update_many(
        {"target": email, "used": False},
        {"$set": {"used": True}},
    )

    await db[OTPS_COL].insert_one(
        {
            "_id": f"OTP-{uuid4().hex[:12]}",
            "target": email,
            "channel": "email",
            "otp_hash": _hash_otp(email, otp),
            "attempts": 0,
            "used": False,
            "created_at": now,
            "expires_at": expires_at,
        }
    )

    is_dev = settings.app_env.lower() == "development"
    sent = await send_otp_email(email, otp, expires_minutes=OTP_TTL_MINUTES)

    if not sent and is_dev:
        logger.info("[DEV OTP] email=%s otp=%s (expires in %sm)", email, otp, OTP_TTL_MINUTES)
    elif not sent and not is_dev:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to deliver OTP email. Please try again shortly.",
        )

    return OtpRequestResponse(
        message="OTP sent to your email address" if sent else "OTP generated (dev fallback)",
        email=email,
        expires_in_seconds=OTP_TTL_MINUTES * 60,
        dev_otp=otp if (is_dev and not sent) else None,
    )


@router.post("/api/auth/otp/verify", response_model=AuthResponse)
async def verify_otp(
    payload: OtpVerifyPayload,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AuthResponse:
    """Verify a 6-digit email OTP and sign in to the registered account."""
    email = str(payload.email).lower().strip()
    user_doc = await _consume_email_otp(db, email, payload.otp)
    token = create_access_token(
        str(user_doc["_id"]),
        {"email": user_doc["email"], "is_eval": bool(user_doc.get("is_eval", False))},
    )
    return AuthResponse(token=token, user=UserResponse(**serialize_user(user_doc)))


@router.post("/api/auth/otp/reset-password", response_model=AuthResponse)
async def reset_password_with_otp(
    payload: OtpResetPasswordPayload,
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AuthResponse:
    """Verify a 6-digit email OTP, update the user's password, and sign them in."""
    email = str(payload.email).lower().strip()
    user_doc = await _consume_email_otp(db, email, payload.otp)
    new_hash = hash_password(payload.new_password)
    await db[USERS_COL].update_one(
        {"_id": user_doc["_id"]},
        {"$set": {"password_hash": new_hash}},
    )
    updated_user = {**user_doc, "password_hash": new_hash}
    token = create_access_token(
        str(updated_user["_id"]),
        {"email": updated_user["email"], "is_eval": bool(updated_user.get("is_eval", False))},
    )
    return AuthResponse(token=token, user=UserResponse(**serialize_user(updated_user)))


async def _consume_email_otp(
    db: AsyncIOMotorDatabase,
    email: str,
    otp_code: str,
) -> Dict[str, Any]:
    otp_doc = await db[OTPS_COL].find_one(
        {"target": email, "used": False},
        sort=[("created_at", -1)],
    )
    if otp_doc is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new OTP.",
        )

    now = utc_now()
    expires_at = otp_doc["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        await db[OTPS_COL].update_one({"_id": otp_doc["_id"]}, {"$set": {"used": True}})
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new OTP.",
        )

    attempts = int(otp_doc.get("attempts", 0))
    if attempts >= OTP_MAX_ATTEMPTS:
        await db[OTPS_COL].update_one({"_id": otp_doc["_id"]}, {"$set": {"used": True}})
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed attempts. Please request a new OTP.",
        )

    expected_hash = otp_doc["otp_hash"]
    provided_hash = _hash_otp(email, otp_code.strip())
    if not hmac.compare_digest(expected_hash, provided_hash):
        new_attempts = attempts + 1
        update_fields: Dict[str, Any] = {"attempts": new_attempts}
        if new_attempts >= OTP_MAX_ATTEMPTS:
            update_fields["used"] = True
        await db[OTPS_COL].update_one({"_id": otp_doc["_id"]}, {"$set": update_fields})
        remaining = max(0, OTP_MAX_ATTEMPTS - new_attempts)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid OTP code. {remaining} attempt(s) remaining.",
        )

    await db[OTPS_COL].update_one(
        {"_id": otp_doc["_id"]},
        {"$set": {"used": True, "verified_at": now}},
    )

    user_doc = await db[USERS_COL].find_one({"email": email})
    if user_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account registered with this email address. Please register first.",
        )
    return user_doc
