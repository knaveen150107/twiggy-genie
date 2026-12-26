"""Standalone entrypoint for the Twiggy Genie Remote MCP Server (Streamable HTTP at /mcp).

Run locally:
    uvicorn server:app --app-dir mcp-server --port 8001 --reload
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import FastAPI  # noqa: E402
from app.db import close_mongo_connection, connect_to_mongo  # noqa: E402
from app.routers import mcp  # noqa: E402
from contextlib import asynccontextmanager  # noqa: E402


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await connect_to_mongo()
    try:
        yield
    finally:
        await close_mongo_connection()


app = FastAPI(title="Twiggy Genie MCP Server", version="1.0.0", lifespan=lifespan)
app.include_router(mcp.router)
