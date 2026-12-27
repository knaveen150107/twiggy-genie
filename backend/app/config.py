"""Configuration loaded from environment variables / backend/.env."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Twiggy Genie Commerce API"
    app_env: str = "development"

    # MongoDB Atlas
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "twiggy_genie"

    # JWT Bearer authentication
    jwt_secret: str = "dev-insecure-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Delivery ETA assumptions
    delivery_speed_kmh: float = 24.0
    delivery_handoff_minutes: int = 5

    # Default user coordinates per city (used when caller has no lat/lng)
    default_city: str = "Bengaluru"

    # Safety thresholds (used in Day 2/3 as well)
    high_value_order_threshold: int = 2000

    # Brevo transactional email & SMS (OTP delivery)
    brevo_api_key: str = ""
    brevo_sender_email: str = ""
    brevo_sender_name: str = "Twiggy"
    brevo_sms_sender: str = "Twiggy"

    # Optional Gemini LLM API (Genie Agent uses Interactions API when set,
    # falling back seamlessly to deterministic graph routing when unset)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-flash-lite-latest"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
