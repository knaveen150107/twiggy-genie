"""Authenticated Genie Agent chat endpoint using the 8 MCP tools."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, Field

from app.db import get_database
from app.security import get_current_user
from app.services.genie_agent import run_genie_turn

router = APIRouter(prefix="/api/agent", tags=["agent"])


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    constraints: Optional[Dict[str, Any]] = None


class ToolTraceItem(BaseModel):
    tool: str
    arguments: Dict[str, Any] = Field(default_factory=dict)
    status: str
    summary: str


class AgentChatResponse(BaseModel):
    reply: str
    tool_trace: List[ToolTraceItem] = Field(default_factory=list)
    pending_preview: Optional[Dict[str, Any]] = None
    clarifying_question: bool = False
    refused_for_safety: bool = False
    constraints: Dict[str, Any] = Field(default_factory=dict)
    engine: str = "deterministic"


@router.post("/chat", response_model=AgentChatResponse)
async def chat_with_genie(
    payload: AgentChatRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> AgentChatResponse:
    result = await run_genie_turn(
        message=payload.message,
        current_user=current_user,
        db=db,
        constraints_in=payload.constraints,
    )
    return AgentChatResponse(**result)
