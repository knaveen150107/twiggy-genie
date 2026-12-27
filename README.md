# Twiggy Genie

Food ordering platform with a **Remote MCP Server (`/mcp`)**, **stateful Genie ordering assistant**, **strict backend safety guardrails**, **GPS-based ETA calculation**, and **React + Vite multi-page frontend** backed by **MongoDB Atlas**.

- **Live Deployment**: https://twiggy-genie-nine-mu.vercel.app
- **Remote MCP Endpoint**: `https://twiggy-genie-nine-mu.vercel.app/mcp`
- **Architecture**: see [ARCHITECTURE.md](ARCHITECTURE.md)
- **Evaluation Report**: see [evaluations/REPORT.md](evaluations/REPORT.md)

## Features

- **Commerce API (FastAPI + MongoDB Atlas)**: 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), auth (`bcrypt` + JWT), Brevo email OTP forgot-password reset, exact `POST /api/eval/token` contract, GPS Haversine ETA calculation, isolated per-user carts, confirmation-ID orders, and an order-status simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Remote MCP Server (`/mcp`)**: Streamable HTTP JSON-RPC 2.0 exposing all **8 authenticated typed tools**:
  `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- **Genie Assistant (`/genie`)**: multi-turn ordering chat with inspectable **MCP Tool Trace**, inline **Order Preview** cards, explicit approval before placing orders, high-value `> ₹2,000` extra approval, clarifying questions for ambiguous requests, allergen conflict refusal, and prompt-injection defense.
- **Current Location (GPS)**: one-click **`Use current location`** button on the Dashboard and Profile page calculates live distance & ETA from the user's actual coordinates and saves them to their profile.

## Quick Start (Local)

```bash
# 1. Python environment
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt -r tests/requirements-dev.txt

# 2. Configure env
cp backend/.env.example backend/.env
# Fill in MONGODB_URI, MONGODB_DB_NAME=twiggy, JWT_SECRET, BREVO_API_KEY, BREVO_SENDER_EMAIL

# 3. Seed MongoDB Atlas (idempotent)
python3 dataset/import_dataset.py

# 4. Run Commerce API + /mcp + /api/agent/chat
uvicorn app.main:app --app-dir backend --reload --port 8000

# 5. Run Frontend
cd frontend && npm install --legacy-peer-deps && npm run dev
```

Or with Docker Compose:

```bash
docker compose up
```

## Connect an External MCP Client

1. Issue a bearer token:
   ```bash
   curl -X POST https://twiggy-genie-nine-mu.vercel.app/api/eval/token \
     -H "Content-Type: application/json" \
     -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
   ```
2. List tools at `/mcp`:
   ```bash
   curl -X POST https://twiggy-genie-nine-mu.vercel.app/mcp \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

## Evaluation Results (40 / 40 Intents)

Run locally:
```bash
.venv/bin/python evaluations/run_eval.py
```

| Metric | Result |
| --- | --- |
| Total intents evaluated | **40** (`dataset/twiggy_genie_v1/intents.json`) |
| Task success rate | **100.0%** (40 / 40) |
| Constraint violations | **0** |
| Average MCP tool calls | **4.15** |
| Average latency | **9.13 ms** |
| p95 latency | **21.55 ms** |
| Estimated model cost | **$0.00** |

## Tests

```bash
.venv/bin/pytest -v tests/
```

Covers auth, exact `POST /api/eval/token` contract, email OTP & password reset, phone registration uniqueness, catalog & ETA, cart guardrails, confirmation IDs (invalid/expired/reused/cross-user/cart-changed), high-value `> ₹2,000` approval, order-status simulator, all 8 MCP tools, forged `user_id` protection, prompt-injection sanitization, and Genie Agent safety checks.

## Environment Variables (`backend/.env` / Vercel)

See [backend/.env.example](backend/.env.example) for the complete template.

- `MONGODB_URI` — MongoDB Atlas connection string
- `MONGODB_DB_NAME` — `twiggy`
- `JWT_SECRET` — long random signing secret
- `APP_ENV` — `development` or `production`
- `CORS_ORIGINS` — comma-separated allowed origins
- `BREVO_API_KEY` — Brevo transactional email API key (optional; for real OTP password reset)
- `BREVO_SENDER_EMAIL` — verified Brevo sender email
- `BREVO_SENDER_NAME` — `Twiggy`
- `GEMINI_API_KEY` — Google Gemini API key (optional; enables LLM function calling in `/api/agent/chat`)
- `GEMINI_MODEL` — defaults to `gemini-flash-lite-latest`

## Test Logins & Eval Token

- **Automated Eval / MCP Clients:** Use `POST /api/eval/token` (exact required contract) to create a fresh isolated user and receive a Bearer token usable on `/mcp` and `/api/*`:
  ```bash
  curl -X POST https://twiggy-genie-nine-mu.vercel.app/api/eval/token \
    -H "Content-Type: application/json" \
    -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
  ```
- **Web App Demo:** Register any email + password on `/register` (no pre-seeded shared admin password is committed to the repo). Use **Forgot password?** on `/login` to test Brevo 6-digit email OTP reset.

## Feature Status

| Requirement | Status | Details |
| --- | --- | --- |
| **M1 Auth & Profile** | Done | Email + password (`bcrypt` + JWT), Brevo email OTP reset, editable address/GPS, diet (`veg`/`jain`/`eggetarian`/`nonveg`), allergens, budget, per-user isolation |
| **M2 Commerce API** | Done | 120 restaurants, 3,000 dishes, filters + Haversine ETA, closed-restaurant blocking, order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) |
| **M3 Remote MCP Server** | Done | Streamable HTTP JSON-RPC 2.0 at `/mcp` with Bearer auth and all 8 typed tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) |
| **M4 Genie Agent** | Done | Multi-turn chat (`/genie`, `POST /api/agent/chat`) using the same 8 MCP tools; clarifying questions, preview + explicit approval, optional Gemini Interactions API with deterministic fallback |
| **M5 Guardrails in Code** | Done | Allergen/diet/closed-restaurant/quantity checks in backend, `> ₹2,000` extra approval, `confirmation_id` enforcement, prompt-injection sanitization (`R023`, `R058`, `R118`), `place_order` excluded from LLM tool declarations |
| **M6 Evals** | Done | Reproducible 40-intent script ([evaluations/run_eval.py](evaluations/run_eval.py)) — **40/40 (100%)**, 0 violations |
| **G1 Streaming + Tool Trace** | Partial | Expandable readable MCP Tool Trace is live on `/genie`; responses are currently JSON (not SSE streaming) |
| **G2 Preference Memory** | Planned | Not yet implemented |
| **G3 Live Tracking in Chat** | Planned | Status simulator is live on `/orders`; not yet pushed into chat via SSE/WebSocket |
| **Bonus (Voice / Hinglish / Group / Weather)** | Planned | Not yet implemented |

## 5-Day Development Record

Summarized from the repository's actual git history:

- **Day 1 (`2026-12-22`) — Commerce API, Dataset & Core Web App:** Audited and imported `twiggy_genie_v1` (120 restaurants, 3,000 dishes); built FastAPI backend (`auth`, `catalog`, `cart`, `orders`, `eta`, `guardrails`, `eval/token`), Brevo email OTP & animated OTP boxes, React + Vite + Tailwind multi-page UI, Day 1 pytest suite, and initial Vercel multi-service config (`b5dd2f2` → `6020a99`).
- **Day 2 (`2026-12-23`) — Auth UX, Editorial Dashboard & Vercel Stability:** Fixed serverless MongoDB cold-start/event-loop handling on Vercel (`9b2a67c`), defaulted login to password + OTP forgot-password reset (`656535c`), upgraded editorial dashboard, floating pill navbar, dish-specific images, and scoped paint transition (`205dcf5`).
- **Day 3 (`2026-12-25`) — Remote Verification & Repo Sync:** Verified deployed backend and synced documentation (`71dfa4d`).
- **Day 4 (`2026-12-26`) — Remote MCP Server, Genie Agent, GPS & Evals:** Implemented all 8 typed MCP tools with prompt-injection sanitizer (`d5fb8fe`), Streamable HTTP `/mcp` router (`cce2658`) & standalone entrypoint (`f6a43ed`), stateful Genie Agent (`b65c9c9`, `48e190b`), Vercel `/mcp` routing (`508fb61`), browser GPS current-location ETA (`d64ddc3` → `95af7c2`), live Genie chat UI with tool trace (`4a3541f`), MCP tests (`a51dbd9`), 40/40 eval suite (`264014c`, `8574a09`), `ARCHITECTURE.md` (`bb311d9`), and `docker-compose.yml` (`c082039`).
- **Day 5 (`2026-12-27`) — Gemini LLM Integration, Docs & Full System Audit:** Integrated optional Google Gemini Interactions API (`gemini-flash-lite-latest`) with automatic deterministic fallback while keeping `place_order` excluded from LLM tool declarations; generated `TWIGGY_GENIE_AI_MCP_GUIDE.pdf`; ran full 14/14 pytest, 40/40 eval, frontend build, secret-history scan, and live Vercel deployment checks.

## AI Usage Log

- **Coding & Architecture Assistant (Antigravity / Gemini):** Used iteratively across all 5 days to scaffold FastAPI routers, React/Vite UI components, MCP JSON-RPC 2.0 endpoint, pytest suites, evaluation harness, documentation, and dish/cuisine visual assets. All safety guardrails (`confirmation_id`, allergen/diet enforcement, `user_id` isolation, injection sanitization) and live tests were verified directly against the codebase and Vercel deployment.
- **Runtime LLM (Optional):** Google Gemini Interactions API (`gemini-flash-lite-latest`) powers natural-language understanding and tool calling in `POST /api/agent/chat` when `GEMINI_API_KEY` is configured, with automatic fallback to the deterministic graph engine. `place_order` is never exposed to the LLM so human approval is enforced in backend code.
