"""Remote MCP Server endpoint using Streamable HTTP JSON-RPC 2.0 at /mcp.

Supports:
  - initialize
  - notifications/initialized
  - ping
  - tools/list
  - tools/call
Authenticated strictly via Authorization: Bearer <token>.
"""

from __future__ import annotations

import json
from typing import Any, Dict

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db import get_database
from app.security import get_current_user
from app.services.mcp_tools import MCP_TOOL_DEFINITIONS, execute_mcp_tool

router = APIRouter(tags=["mcp"])

MCP_PROTOCOL_VERSION = "2025-03-26"


@router.get("/mcp")
async def mcp_info() -> dict:
    """Discovery metadata for the Remote MCP server."""
    return {
        "name": "twiggy-genie-mcp",
        "version": "1.0.0",
        "transport": "streamable-http",
        "protocolVersion": MCP_PROTOCOL_VERSION,
        "auth": "Bearer token required on POST /mcp",
        "tools": [t["name"] for t in MCP_TOOL_DEFINITIONS],
    }


@router.post("/mcp")
async def mcp_rpc(
    request: Request,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> JSONResponse:
    """Handle authenticated MCP JSON-RPC 2.0 requests."""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse(
            status_code=400,
            content={"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}},
        )

    req_id = body.get("id")
    method = body.get("method")
    params = body.get("params") or {}

    if method == "initialize":
        return JSONResponse(
            content={
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": MCP_PROTOCOL_VERSION,
                    "capabilities": {"tools": {"listChanged": False}},
                    "serverInfo": {"name": "twiggy-genie-mcp", "version": "1.0.0"},
                },
            }
        )

    if method == "notifications/initialized":
        return JSONResponse(content={"jsonrpc": "2.0", "id": req_id, "result": {}})

    if method == "ping":
        return JSONResponse(content={"jsonrpc": "2.0", "id": req_id, "result": {}})

    if method == "tools/list":
        return JSONResponse(
            content={
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"tools": MCP_TOOL_DEFINITIONS},
            }
        )

    if method == "tools/call":
        tool_name = params.get("name", "")
        arguments = params.get("arguments") or {}
        if tool_name not in {t["name"] for t in MCP_TOOL_DEFINITIONS}:
            return JSONResponse(
                content={
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "error": {"code": -32602, "message": f"Unknown tool: {tool_name}"},
                }
            )
        result = await execute_mcp_tool(tool_name, arguments, current_user, db)
        is_error = "error" in result
        return JSONResponse(
            content={
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(result, default=str)}],
                    "structuredContent": result,
                    "isError": is_error,
                },
            }
        )

    return JSONResponse(
        content={
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32601, "message": f"Method not found: {method}"},
        }
    )
