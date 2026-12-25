# Twiggy Genie (MongoDB Atlas Edition)

Day 1 Foundation + Commerce API for **Twiggy Genie**, built with **FastAPI** and **MongoDB Atlas** (`motor` / `pymongo`).

## Setup

### 1. Create a virtual environment and install dependencies

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Configure MongoDB Atlas

Copy `backend/.env.example` to `backend/.env` and set your MongoDB Atlas connection string:

```bash
cp backend/.env.example backend/.env
```

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority&appName=twiggy-genie
MONGODB_DB_NAME=twiggy_genie
JWT_SECRET=<your-long-random-secret>
```

### 3. Import the dataset (idempotent)

```bash
python3 dataset/import_dataset.py
```

This upserts all **120 restaurants** (`R001`–`R120`) and **3,000 dishes** (`D0001`–`D3000`) while preserving original IDs and creating all collection indexes.

### 4. Run the Commerce API

```bash
uvicorn app.main:app --app-dir backend --reload --port 8000
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 5. Run Day 1 tests

```bash
pytest -v tests/test_day1_api.py
```

Tests use `mongomock-motor` so they verify every endpoint, import idempotency, guardrail, ETA calculation, and per-user isolation without requiring live Atlas credentials.

## Day 1 API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Service health check |
| `POST` | `/api/auth/register` | No | Register a user account + profile |
| `POST` | `/api/auth/login` | No | Login with email/password |
| `GET` | `/api/auth/me` | Bearer | Get authenticated user profile |
| `PATCH` | `/api/auth/me/profile` | Bearer | Update user diet/allergen/city/budget profile |
| `POST` | `/api/eval/token` | No | Create fresh eval user, returns `{"token": "..."}` |
| `GET` | `/api/restaurants` | No | Search/filter restaurants with ETA calculation |
| `GET` | `/api/restaurants/{id}` | No | Restaurant details + ETA |
| `GET` | `/api/restaurants/{id}/menu` | No | Filtered menu with per-dish ETA |
| `GET` | `/api/dishes/{id}` | No | Single dish details + ETA |
| `GET` | `/api/cart` | Bearer | View authenticated user's cart |
| `POST` | `/api/cart/items` | Bearer | Add item (enforces diet, allergen, open-status, single-restaurant, qty) |
| `PATCH` | `/api/cart/items/{dish_id}` | Bearer | Update quantity (`0` removes item) |
| `DELETE` | `/api/cart/items/{dish_id}` | Bearer | Remove dish from cart |
| `DELETE` | `/api/cart` | Bearer | Clear cart |
Day 2:
backend verification completed
