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

## Data Model (MongoDB Atlas — `twiggy`)

| Collection | Key Fields & Purpose | Isolation / Safety Rule |
| --- | --- | --- |
| `users` | `id`, `name`, `email` (unique), `phone` (sparse unique), `password_hash`, `diet`, `allergens[]`, `budget`, `city`, `lat`, `lng`, `address` | Credentials hashed with `bcrypt`; identity always resolved from signed JWT |
| `restaurants` | `id` (`R001`–`R120`), `name`, `city`, `cuisine`, `rating`, `price_band` (`1–3`), `is_open`, `lat`, `lng`, `description` | Closed restaurants rejected on cart/order; descriptions sanitized before returning |
| `dishes` | `id` (`D0001`–`D3000`), `restaurant_id`, `name`, `price`, `diet` (`veg`/`jain`/`egg`/`nonveg`), `allergens[]`, `spice_level` (`0–5`), `prep_minutes`, `is_available` | Filtered & re-validated on every `add_to_cart` call |
| `carts` | `user_id` (unique per user), `restaurant_id`, `items[]` (`dish_id`, `quantity`, `price`, snapshots) | Strictly scoped to authenticated `user_id`; single-restaurant rule enforced |
| `confirmations` | `confirmation_id`, `user_id`, `cart_hash`, `total`, `requires_high_value_approval`, `expires_at`, `used` | Short-lived, single-use, bound to both `user_id` and exact `cart_hash` |
| `orders` | `id`, `user_id`, `restaurant_id`, `items[]`, `subtotal`, `delivery_fee`, `tax`, `total`, `status`, `status_history[]`, `eta_minutes` | Per-user isolated; transitions enforced via `VALID_ORDER_TRANSITIONS` |
| `otps` | `email`, `code_hash`, `purpose`, `expires_at`, `used` | Used for forgot-password reset via Brevo email |

## Key Design Trade-offs

- **Confirmation ID in Backend Code (vs. Prompt-Only Confirmation):** Storing a short-lived, cart-hash-bound `confirmation_id` in MongoDB guarantees that neither a hallucinating LLM nor a prompt-injected restaurant description can execute `place_order` without an explicit preview and user approval. Furthermore, `place_order` is intentionally omitted from Gemini tool declarations.
- **Deterministic Graph + Optional Gemini Interactions API:** `genie_agent.py` uses Google Gemini (`gemini-flash-lite-latest`) for flexible natural-language tool calling when `GEMINI_API_KEY` is configured, and falls back seamlessly to a deterministic state pipeline when offline or rate-limited. This gives **100% reproducible 40/40 evals** at `$0.00` fallback cost without sacrificing conversational UX.
- **Unified `/mcp` Router + Standalone Entrypoint:** Mounting `mcp.router` inside FastAPI (`vercel.json` routes `/mcp` to `backend`) keeps Vercel multi-service deployment simple and fast on a single domain, while `mcp-server/server.py` allows running the MCP server independently on port `8001`.
- **Haversine ETA Calculation:** Computing `prep_minutes + distance_travel_minutes + handoff_buffer` from real GPS coordinates (with city centroid fallback) keeps latency low and avoids external map API rate limits or billing keys.
- **Serverless-Safe MongoDB Client:** On Vercel (`VERCEL=1`), `db.py` skips blocking startup `create_indexes()`, binds `AsyncIOMotorClient` to the active event loop, and uses 5s selection timeouts to prevent cold-start `500` errors.
