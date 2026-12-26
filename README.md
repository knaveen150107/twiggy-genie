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

- `MONGODB_URI` — MongoDB Atlas connection string
- `MONGODB_DB_NAME` — `twiggy`
- `JWT_SECRET` — long random signing secret
- `APP_ENV` — `development` or `production`
- `CORS_ORIGINS` — comma-separated allowed origins
- `BREVO_API_KEY` — Brevo transactional email API key
- `BREVO_SENDER_EMAIL` — verified Brevo sender email
- `BREVO_SENDER_NAME` — `Twiggy`
