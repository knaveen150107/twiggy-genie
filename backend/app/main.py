"""Twiggy Genie Commerce API entrypoint (FastAPI + MongoDB Atlas)."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import IS_SERVERLESS, close_mongo_connection, connect_to_mongo
from app.routers import agent, auth, cart, catalog, mcp, orders


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not IS_SERVERLESS:
        await connect_to_mongo()
    try:
        yield
    finally:
        await close_mongo_connection()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description="Day 1 Commerce API for Twiggy Genie backed by MongoDB Atlas.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request, exc: Exception) -> JSONResponse:
        # Return structured JSON error instead of opaque HTML 500 on serverless
        return JSONResponse(
            status_code=500,
            content={"detail": f"Internal server error: {type(exc).__name__}: {exc}"},
        )

    @app.get("/health", tags=["health"])
    async def health() -> dict:
        settings_now = get_settings()
        return {
            "status": "ok",
            "service": settings_now.app_name,
            "database": "mongodb",
            "mongodb_uri_configured": bool(
                settings_now.mongodb_uri and "localhost" not in settings_now.mongodb_uri
            ),
            "brevo_configured": bool(settings_now.brevo_api_key and settings_now.brevo_sender_email),
            "gemini_configured": bool(settings_now.gemini_api_key),
        }

    app.include_router(auth.router)
    app.include_router(catalog.router)
    app.include_router(cart.router)
    app.include_router(orders.router)
    app.include_router(mcp.router)
    app.include_router(agent.router)
    return app


app = create_app()
