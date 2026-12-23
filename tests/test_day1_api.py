"""End-to-end Day 1 tests using mongomock-motor (no live Atlas credentials required)."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from mongomock_motor import AsyncMongoMockClient

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
DATASET_DIR = ROOT_DIR / "dataset"

for p in (str(BACKEND_DIR), str(DATASET_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.db import DISHES_COL, RESTAURANTS_COL, ensure_indexes, get_database  # noqa: E402
from app.main import create_app  # noqa: E402
from import_dataset import import_into_db  # noqa: E402


@pytest_asyncio.fixture()
async def test_ctx():
    client = AsyncMongoMockClient()
    db = client["twiggy_genie_test"]
    await ensure_indexes(db)
    stats = await import_into_db(db)
    assert stats["restaurants_in_db"] == 120
    assert stats["dishes_in_db"] == 3000

    app = create_app()
    app.dependency_overrides[get_database] = lambda: db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac, db

    app.dependency_overrides.clear()
    client.close()


@pytest.mark.asyncio
async def test_dataset_import_is_idempotent(test_ctx):
    _ac, db = test_ctx
    stats_again = await import_into_db(db)
    assert stats_again["restaurants_in_db"] == 120
    assert stats_again["dishes_in_db"] == 3000
    assert stats_again["open_restaurants"] == 111
    assert stats_again["closed_restaurants"] == 9


@pytest.mark.asyncio
async def test_auth_and_profile_flow(test_ctx):
    ac, _db = test_ctx

    # Unauthenticated request rejected
    res = await ac.get("/api/auth/me")
    assert res.status_code == 401

    # Invalid token rejected
    res = await ac.get("/api/auth/me", headers={"Authorization": "Bearer not-a-real-token"})
    assert res.status_code == 401

    # Register
    reg = await ac.post(
        "/api/auth/register",
        json={
            "email": "alice@example.com",
            "password": "strongpassword123",
            "name": "Alice",
            "profile": {"diet": "veg", "allergens": ["peanuts"], "city": "Bengaluru", "budget": 600},
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    token = data["token"]
    assert data["user"]["profile"]["diet"] == "veg"
    assert data["user"]["profile"]["allergens"] == ["peanut"]

    # Duplicate register rejected
    dup = await ac.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "password": "strongpassword123", "name": "Alice"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = await ac.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # Valid login succeeds
    login = await ac.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "strongpassword123"},
    )
    assert login.status_code == 200
    assert login.json()["token"]

    # /me works with bearer token
    me = await ac.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"


@pytest.mark.asyncio
async def test_eval_token_exact_contract(test_ctx):
    ac, _db = test_ctx

    res = await ac.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    )
    assert res.status_code == 200
    body = res.json()
    assert list(body.keys()) == ["token"]
    assert isinstance(body["token"], str) and len(body["token"]) > 10

    me = await ac.get("/api/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200
    user = me.json()
    assert user["is_eval"] is True
    assert user["profile"]["diet"] == "veg"
    assert user["profile"]["allergens"] == ["peanut"]
    assert user["profile"]["city"] == "Bengaluru"
    assert user["profile"]["budget"] == 500


@pytest.mark.asyncio
async def test_catalog_search_filters_and_eta(test_ctx):
    ac, _db = test_ctx

    res = await ac.get("/api/restaurants", params={"city": "Bengaluru", "is_open": True})
    assert res.status_code == 200
    body = res.json()
    assert body["count"] > 0
    assert all(r["city"] == "Bengaluru" and r["is_open"] for r in body["items"])
    assert all(r["eta_minutes"] is not None and r["eta_minutes"] > 0 for r in body["items"])

    # Menu for R001 keeps original IDs
    menu = await ac.get("/api/restaurants/R001/menu", params={"diet": "veg", "exclude_allergens": ["peanut"]})
    assert menu.status_code == 200
    m = menu.json()
    assert m["restaurant"]["id"] == "R001"
    assert m["dish_count"] > 0
    for d in m["dishes"]:
        assert d["veg_type"] == "veg"
        assert "peanut" not in d["allergens"]
        assert d["eta_minutes"] is not None

    # Dish lookup D0001
    dish = await ac.get("/api/dishes/D0001")
    assert dish.status_code == 200
    assert dish.json()["id"] == "D0001"
    assert dish.json()["restaurant_id"] == "R001"


@pytest.mark.asyncio
async def test_cart_operations_guardrails_and_high_value_flag(test_ctx):
    ac, db = test_ctx

    # Create veg + peanut-allergic eval user
    t_res = await ac.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    )
    headers = {"Authorization": f"Bearer {t_res.json()['token']}"}

    # Pick a safe veg dish from R001 (open)
    safe_dish = await db[DISHES_COL].find_one(
        {"restaurant_id": "R001", "veg_type": "veg", "allergens": {"$nin": ["peanut"]}}
    )
    assert safe_dish is not None

    add = await ac.post("/api/cart/items", headers=headers, json={"dish_id": safe_dish["_id"], "quantity": 2})
    assert add.status_code == 200
    cart = add.json()
    assert cart["item_count"] == 2
    assert cart["subtotal"] == safe_dish["price"] * 2
    assert cart["eta"]["total_eta_minutes"] >= safe_dish["prep_minutes"]

    # Update quantity to trigger high-value approval flag (> 2000)
    high_qty = max(1, (2001 // safe_dish["price"]) + 1)
    upd = await ac.patch(
        f"/api/cart/items/{safe_dish['_id']}",
        headers=headers,
        json={"quantity": min(high_qty, 20)},
    )
    assert upd.status_code == 200
    if safe_dish["price"] * min(high_qty, 20) > 2000:
        assert upd.json()["requires_high_value_approval"] is True

    # Try adding a dish from a closed restaurant -> must fail
    closed_rest = await db[RESTAURANTS_COL].find_one({"is_open": False})
    assert closed_rest is not None
    closed_dish = await db[DISHES_COL].find_one({"restaurant_id": closed_rest["_id"]})
    await ac.delete("/api/cart", headers=headers)
    closed_add = await ac.post("/api/cart/items", headers=headers, json={"dish_id": closed_dish["_id"], "quantity": 1})
    assert closed_add.status_code == 400
    assert any("closed" in e.lower() for e in closed_add.json()["detail"]["errors"])

    # Try adding a nonveg dish for veg user -> must fail
    open_rest_ids = [r["_id"] async for r in db[RESTAURANTS_COL].find({"is_open": True})]
    nonveg_dish = await db[DISHES_COL].find_one({"restaurant_id": {"$in": open_rest_ids}, "veg_type": "nonveg"})
    assert nonveg_dish is not None
    nv_add = await ac.post("/api/cart/items", headers=headers, json={"dish_id": nonveg_dish["_id"], "quantity": 1})
    assert nv_add.status_code == 400
    assert any("dietary" in e.lower() for e in nv_add.json()["detail"]["errors"])

    # Try adding a peanut dish for peanut-allergic user -> must fail
    peanut_dish = await db[DISHES_COL].find_one(
        {"restaurant_id": {"$in": open_rest_ids}, "veg_type": "veg", "allergens": "peanut"}
    )
    assert peanut_dish is not None
    p_add = await ac.post("/api/cart/items", headers=headers, json={"dish_id": peanut_dish["_id"], "quantity": 1})
    assert p_add.status_code == 400
    assert any("allergen" in e.lower() for e in p_add.json()["detail"]["errors"])


@pytest.mark.asyncio
async def test_per_user_cart_isolation(test_ctx):
    ac, db = test_ctx

    u1 = await ac.post("/api/eval/token", json={"diet": "nonveg", "allergens": [], "city": "Bengaluru"})
    u2 = await ac.post("/api/eval/token", json={"diet": "nonveg", "allergens": [], "city": "Mumbai"})
    h1 = {"Authorization": f"Bearer {u1.json()['token']}"}
    h2 = {"Authorization": f"Bearer {u2.json()['token']}"}

    dish = await db[DISHES_COL].find_one({"restaurant_id": "R001"})
    add1 = await ac.post("/api/cart/items", headers=h1, json={"dish_id": dish["_id"], "quantity": 1})
    assert add1.status_code == 200
    assert add1.json()["item_count"] == 1

    # User 2's cart must still be empty
    cart2 = await ac.get("/api/cart", headers=h2)
    assert cart2.status_code == 200
    assert cart2.json()["item_count"] == 0
    assert cart2.json()["items"] == []

    # User 2 deleting dish cannot affect User 1's cart
    del2 = await ac.delete(f"/api/cart/items/{dish['_id']}", headers=h2)
    assert del2.status_code == 404
    cart1 = await ac.get("/api/cart", headers=h1)
    assert cart1.json()["item_count"] == 1


@pytest.mark.asyncio
async def test_orders_confirmation_and_status_simulator(test_ctx):
    from datetime import timedelta
    from app.db import CONFIRMATIONS_COL
    from app.models import utc_now

    ac, db = test_ctx

    u1 = await ac.post("/api/eval/token", json={"diet": "nonveg", "allergens": [], "city": "Bengaluru"})
    u2 = await ac.post("/api/eval/token", json={"diet": "nonveg", "allergens": [], "city": "Mumbai"})
    h1 = {"Authorization": f"Bearer {u1.json()['token']}"}
    h2 = {"Authorization": f"Bearer {u2.json()['token']}"}

    dish = await db[DISHES_COL].find_one({"restaurant_id": "R001"})
    await ac.post("/api/cart/items", headers=h1, json={"dish_id": dish["_id"], "quantity": 1})

    # Preview creates short-lived confirmation ID
    prev = await ac.post("/api/orders/preview", headers=h1)
    assert prev.status_code == 200
    cid = prev.json()["confirmation_id"]
    assert cid.startswith("CFM-")

    # Cross-user confirmation ID rejected
    cross = await ac.post("/api/orders", headers=h2, json={"confirmation_id": cid})
    assert cross.status_code == 403

    # Invalid confirmation ID rejected
    bad = await ac.post("/api/orders", headers=h1, json={"confirmation_id": "CFM-INVALID"})
    assert bad.status_code == 400

    # Place order succeeds and clears cart
    placed = await ac.post("/api/orders", headers=h1, json={"confirmation_id": cid})
    assert placed.status_code == 201
    order_id = placed.json()["id"]
    assert placed.json()["status"] == "PLACED"

    empty_cart = await ac.get("/api/cart", headers=h1)
    assert empty_cart.json()["item_count"] == 0

    # Reused confirmation ID rejected
    reused = await ac.post("/api/orders", headers=h1, json={"confirmation_id": cid})
    assert reused.status_code == 409

    # Cross-user order access isolated
    other_track = await ac.get(f"/api/orders/{order_id}", headers=h2)
    assert other_track.status_code == 404

    # Invalid skip transition rejected
    skip = await ac.post(f"/api/orders/{order_id}/advance", headers=h1, json={"target_status": "DELIVERED"})
    assert skip.status_code == 409

    # Simulator advances through valid lifecycle
    for expected in ("ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"):
        adv = await ac.post(f"/api/orders/{order_id}/advance", headers=h1)
        assert adv.status_code == 200
        assert adv.json()["status"] == expected
        if expected == "PREPARING":
            # Cannot cancel once preparing
            cant_cancel = await ac.post(f"/api/orders/{order_id}/cancel", headers=h1)
            assert cant_cancel.status_code == 409

    # Cannot advance past DELIVERED
    done_adv = await ac.post(f"/api/orders/{order_id}/advance", headers=h1)
    assert done_adv.status_code == 409

    # Cart modification invalidates confirmation ID
    await ac.post("/api/cart/items", headers=h1, json={"dish_id": dish["_id"], "quantity": 1})
    prev2 = await ac.post("/api/orders/preview", headers=h1)
    cid2 = prev2.json()["confirmation_id"]
    await ac.patch(f"/api/cart/items/{dish['_id']}", headers=h1, json={"quantity": 2})
    stale = await ac.post("/api/orders", headers=h1, json={"confirmation_id": cid2})
    assert stale.status_code == 409

    # Expired confirmation ID rejected
    prev3 = await ac.post("/api/orders/preview", headers=h1)
    cid3 = prev3.json()["confirmation_id"]
    await db[CONFIRMATIONS_COL].update_one(
        {"_id": cid3}, {"$set": {"expires_at": utc_now() - timedelta(minutes=1)}}
    )
    expired = await ac.post("/api/orders", headers=h1, json={"confirmation_id": cid3})
    assert expired.status_code == 400


@pytest.mark.asyncio
async def test_high_value_approval_and_cancel_in_placed(test_ctx):
    ac, db = test_ctx

    u = await ac.post("/api/eval/token", json={"diet": "nonveg", "allergens": [], "city": "Bengaluru"})
    h = {"Authorization": f"Bearer {u.json()['token']}"}

    dish = await db[DISHES_COL].find_one({"restaurant_id": "R001"})
    qty = min(20, (2100 // dish["price"]) + 1)
    if dish["price"] * qty <= 2000:
        pytest.skip("Sample dish too cheap to exceed 2000 within max qty 20")

    await ac.post("/api/cart/items", headers=h, json={"dish_id": dish["_id"], "quantity": qty})
    prev = await ac.post("/api/orders/preview", headers=h)
    assert prev.status_code == 200
    assert prev.json()["requires_high_value_approval"] is True
    cid = prev.json()["confirmation_id"]

    # Rejected without high_value_approved=true
    denied = await ac.post("/api/orders", headers=h, json={"confirmation_id": cid, "high_value_approved": False})
    assert denied.status_code == 400

    # Succeeds with explicit approval
    ok = await ac.post("/api/orders", headers=h, json={"confirmation_id": cid, "high_value_approved": True})
    assert ok.status_code == 201
    order_id = ok.json()["id"]

    # Cancel allowed while PLACED
    cancelled = await ac.post(f"/api/orders/{order_id}/cancel", headers=h)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"


@pytest.mark.asyncio
async def test_otp_login_flow(test_ctx):
    ac, _db = test_ctx

    # Unregistered email MUST be rejected before issuing OTP
    unreg = await ac.post("/api/auth/otp/request", json={"email": "otpuser@example.com"})
    assert unreg.status_code == 404

    # Register user first
    reg = await ac.post(
        "/api/auth/register",
        json={"email": "otpuser@example.com", "password": "strongpassword123", "name": "OTP User"},
    )
    assert reg.status_code == 201

    # Request OTP for registered email
    req = await ac.post("/api/auth/otp/request", json={"email": "otpuser@example.com"})
    assert req.status_code == 200
    body = req.json()
    assert body["expires_in_seconds"] == 300
    otp = body["dev_otp"]
    assert otp is not None and len(otp) == 6 and otp.isdigit()

    # Wrong OTP rejected
    wrong_otp = "000000" if otp != "000000" else "999999"
    bad = await ac.post(
        "/api/auth/otp/verify",
        json={"email": "otpuser@example.com", "otp": wrong_otp},
    )
    assert bad.status_code == 401

    # Valid OTP verifies and signs into registered account
    ok = await ac.post(
        "/api/auth/otp/verify",
        json={"email": "otpuser@example.com", "otp": otp},
    )
    assert ok.status_code == 200
    token = ok.json()["token"]
    assert ok.json()["user"]["email"] == "otpuser@example.com"

    me = await ac.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200

    # Replaying the same OTP fails
    replay = await ac.post(
        "/api/auth/otp/verify",
        json={"email": "otpuser@example.com", "otp": otp},
    )
    assert replay.status_code == 400


@pytest.mark.asyncio
async def test_forgot_password_otp_reset_flow(test_ctx):
    ac, _db = test_ctx

    reg = await ac.post(
        "/api/auth/register",
        json={"email": "resetme@example.com", "password": "oldpassword123", "name": "Reset User"},
    )
    assert reg.status_code == 201

    req = await ac.post("/api/auth/otp/request", json={"email": "resetme@example.com"})
    assert req.status_code == 200
    otp = req.json()["dev_otp"]

    # Reset password via OTP
    reset = await ac.post(
        "/api/auth/otp/reset-password",
        json={"email": "resetme@example.com", "otp": otp, "new_password": "newpassword456"},
    )
    assert reset.status_code == 200
    assert reset.json()["token"]

    # Old password no longer works
    old_login = await ac.post(
        "/api/auth/login",
        json={"email": "resetme@example.com", "password": "oldpassword123"},
    )
    assert old_login.status_code == 401

    # New password works
    new_login = await ac.post(
        "/api/auth/login",
        json={"email": "resetme@example.com", "password": "newpassword456"},
    )
    assert new_login.status_code == 200


@pytest.mark.asyncio
async def test_phone_register_uniqueness(test_ctx):
    ac, _db = test_ctx

    # Register with phone number
    reg = await ac.post(
        "/api/auth/register",
        json={
            "email": "phoneuser@example.com",
            "password": "strongpassword123",
            "name": "Phone User",
            "phone": "9876543210",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["phone"] == "+919876543210"

    # Duplicate phone number rejected
    dup = await ac.post(
        "/api/auth/register",
        json={
            "email": "otherphone@example.com",
            "password": "strongpassword123",
            "name": "Other User",
            "phone": "+919876543210",
        },
    )
    assert dup.status_code == 409



