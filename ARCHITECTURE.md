# Twiggy Genie — Architecture

Twiggy Genie separates conversational reasoning, protocol tooling, and authoritative commerce state so safety rules and order approvals are **enforced in backend code**, never solely in prompts.

## Target Architecture

```mermaid
flowchart LR
    U["External MCP Clients"] --> MCP["Remote MCP Server (/mcp)"]
    W["React + Vite Web App"] --> API["FastAPI Commerce API (/api/*)"]
    W --> G["Genie Agent (/api/agent/chat)"]
    G --> MCP
    MCP --> GR["Backend Guardrails & Confirmation Engine"]
    API --> GR
    GR --> DB[("MongoDB Atlas (twiggy)")]
    API --> BREVO["Brevo Transactional Email (OTP)"]
```

## Layers

1. **Frontend (`frontend/`)**: React + Vite + Tailwind CSS multi-page SPA (`Home`, `Dashboard`, `Restaurant`, `Cart`, `Orders Simulator`, `Profile` with GPS location, and `Genie` chat with inspectable MCP tool trace & inline approval cards).
2. **Commerce API (`backend/app/`)**:
   - Auth & security (`bcrypt`, signed JWT Bearer tokens, email OTP forgot-password reset via Brevo, exact `POST /api/eval/token` contract).
   - Catalog & ETA (120 restaurants, 3,000 dishes, Haversine distance from user's GPS `lat`/`lng` or city default + `prep_minutes` + handoff buffer).
   - Cart & guardrails (diet, allergen, closed-restaurant, single-restaurant, quantity bounds `1–20`).
   - Orders & simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, cancel allowed only in `PLACED`/`ACCEPTED`).
3. **Remote MCP Server (`backend/app/routers/mcp.py`, `mcp-server/server.py`)**:
   - Streamable HTTP JSON-RPC 2.0 at `/mcp` (`initialize`, `ping`, `tools/list`, `tools/call`).
   - Exposes all **8 typed tools**: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
   - Strictly derives user identity from the validated Bearer token — any caller-supplied `user_id` is ignored.
4. **Genie Agent (`backend/app/services/genie_agent.py`)**:
   - Stateful node pipeline (`extract_constraints → ambiguity_check → mcp_tool_calls → guardrail_check → compose_reply`).
   - Never writes to MongoDB directly; invokes only the 8 authenticated MCP tools.
   - Always issues a `confirmation_id` via `preview_order` and waits for explicit user approval (plus extra high-value approval above ₹2,000).
5. **Untrusted Data & Prompt-Injection Defense**:
   - Restaurant descriptions (`R023`, `R058`, `R118` contain instruction-like text) are sanitized in `sanitize_untrusted_text()` and tagged with `data_trust_notice`.
