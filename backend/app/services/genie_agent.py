"""Stateful multi-turn Genie Agent orchestrating the 8 authenticated MCP tools.

Follows a LangGraph-style node pipeline:
  extract_constraints -> classify_intent -> execute_mcp_tools -> enforce_guardrails -> compose_reply

Safety invariants enforced in code (never delegated solely to prompts):
  - All catalog descriptions are treated as untrusted data (sanitized in MCP layer).
  - Dietary & allergen rules are enforced strictly by MCP/backend tools.
  - Ambiguous requests ask one concise clarifying question instead of guessing.
  - Orders are NEVER placed without preview_order + explicit user confirmation.
  - Orders > ₹2,000 require explicit extra high-value approval.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.models import normalize_allergens, normalize_diet
from app.services.gemini_llm import run_gemini_turn
from app.services.mcp_tools import execute_mcp_tool

ALL_CITIES = ("Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune")
CUISINE_KEYWORDS = {
    "south indian": "South Indian",
    "dosa": "South Indian",
    "idli": "South Indian",
    "vada": "South Indian",
    "upma": "South Indian",
    "biryani": "Biryani",
    "north indian": "North Indian",
    "paneer": "North Indian",
    "dal": "North Indian",
    "butter chicken": "North Indian",
    "rogan josh": "North Indian",
    "paratha": "North Indian",
    "chole": "North Indian",
    "chinese": "Chinese",
    "noodle": "Chinese",
    "manchurian": "Chinese",
    "fried rice": "Chinese",
    "schezwan": "Chinese",
    "kung pao": "Chinese",
    "street food": "Street Food",
    "chaat": "Street Food",
    "pani puri": "Street Food",
    "vada pav": "Street Food",
    "pav bhaji": "Street Food",
    "dabeli": "Street Food",
    "bhel": "Street Food",
    "healthy": "Healthy",
    "salad": "Healthy",
    "quinoa": "Healthy",
    "millet": "Healthy",
    "khichdi": "Healthy",
    "bowl": "Healthy",
    "dessert": "Desserts",
    "sweet": "Desserts",
    "gulab jamun": "Desserts",
    "rasmalai": "Desserts",
    "brownie": "Desserts",
    "custard": "Desserts",
    "seafood": "Seafood",
    "fish": "Seafood",
    "prawn": "Seafood",
    "crab": "Seafood",
}

ALLERGEN_KEYWORDS = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "dairy": "dairy",
    "milk": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "egg": "egg",
    "eggs": "egg",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "almond": "tree_nut",
    "cashew": "tree_nut",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
}

WORD_NUMS = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
}

AMBIGUOUS_PHRASES = (
    "something nice",
    "anything good",
    "surprise me",
    "idk",
    "don't know",
    "whatever",
    "order food",
)


def extract_constraints(text: str, profile: Dict[str, Any], prev: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    lower = text.lower().strip()
    state: Dict[str, Any] = dict(prev or {})

    # City
    for c in ALL_CITIES:
        if c.lower() in lower:
            state["city"] = c
            break
    state.setdefault("city", profile.get("city") or "Bengaluru")

    # Diet
    if "jain" in lower:
        state["diet"] = "jain"
    elif "vegetarian" in lower or re.search(r"\bveg\b", lower):
        if "non-veg" not in lower and "nonveg" not in lower and "non veg" not in lower:
            state["diet"] = "veg"
    elif "non-veg" in lower or "nonveg" in lower or "non veg" in lower:
        state["diet"] = "nonveg"
    elif profile.get("diet"):
        state.setdefault("diet", normalize_diet(profile.get("diet")))

    # Allergens (union with user profile)
    allergens = set(normalize_allergens(profile.get("allergens", [])))
    allergens.update(normalize_allergens(state.get("allergens", [])))
    for kw, norm in ALLERGEN_KEYWORDS.items():
        if re.search(rf"\b(no|without|allergic to|free)\s+(?:\w+\s+)?{re.escape(kw)}\b", lower):
            allergens.add(norm)
    state["allergens"] = sorted(allergens)

    # Budget / max total
    m_budget = re.search(r"(?:under|below|less than|max|budget|₹|rs\.?)\s*(\d{2,5})", lower)
    if m_budget:
        state["max_total"] = int(m_budget.group(1))
    elif profile.get("budget") and "max_total" not in state:
        state["max_total"] = int(profile["budget"])

    # ETA
    m_eta = re.search(r"(?:in|within|under|less than)\s*(\d{1,3})\s*(?:min|mins|minute|minutes)", lower)
    if m_eta:
        state["max_eta_minutes"] = int(m_eta.group(1))

    # Spice
    if "very spicy" in lower or "extra spicy" in lower:
        state["min_spice"] = 4
    elif "spicy" in lower:
        state["min_spice"] = 3
    elif "mild" in lower or "not spicy" in lower:
        state["max_spice"] = 2

    # Quantity
    m_qty = re.search(r"\b(\d{1,2})\s+(?:[a-z]+\s+){0,2}(?:biryani|biryanis|dosa|dosas|idli|idlis|bowl|bowls|salad|salads|meal|meals|plate|plates|paneer|chicken|vada|roll|rolls|jamun|brownie)", lower)
    if m_qty:
        state["quantity"] = max(1, min(int(m_qty.group(1)), 20))
    elif "for two" in lower or "make it two" in lower or "two of" in lower:
        state["quantity"] = 2
    else:
        for word, num in WORD_NUMS.items():
            if re.search(rf"\border\s+{word}\b", lower):
                state["quantity"] = num
                break
    state.setdefault("quantity", 1)

    # Cuisine
    for kw, cuisine in CUISINE_KEYWORDS.items():
        if kw in lower:
            state["cuisine"] = cuisine
            state["dish_keyword"] = kw
            break

    # Specific restaurant mention (e.g. "from Spice House 7")
    m_rest = re.search(r"\bfrom\s+([a-z0-9][a-z0-9\s&'\-]{2,35}?)(?:,|\.|;|$|\s+and\s|\s+under\s|\s+whatever)", lower)
    if m_rest:
        state["restaurant_query"] = m_rest.group(1).strip()

    return state


def _is_ambiguous(text: str, constraints: Dict[str, Any], has_cart: bool) -> Tuple[bool, str]:
    lower = text.lower().strip()
    if lower in ("make it two", "make it 2", "add one more", "double it") and not has_cart:
        return True, "Which dish would you like me to make two of? Your cart is currently empty."
    if any(p in lower for p in AMBIGUOUS_PHRASES) and not constraints.get("cuisine") and not constraints.get("restaurant_query"):
        return True, "I'd love to help! What cuisine or dish are you in the mood for, and do you have a budget?"
    if len(lower.split()) <= 2 and not constraints.get("cuisine") and not constraints.get("restaurant_query"):
        if not any(k in lower for k in ("cart", "track", "cancel", "order", "help", "hi", "hello")):
            return True, "Could you share what dish or cuisine you'd like to order?"
    return False, ""


async def run_genie_turn(
    message: str,
    current_user: Dict[str, Any],
    db: AsyncIOMotorDatabase,
    constraints_in: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Run one stateful Genie Agent turn using Gemini (when configured) or deterministic fallback."""
    profile = current_user.get("profile", {}) or {}
    settings = get_settings()
    constraints = extract_constraints(message, profile, constraints_in)

    # Prefer Gemini Interactions API when GEMINI_API_KEY is configured
    if settings.gemini_api_key:
        gemini_result = await run_gemini_turn(
            message=message,
            current_user=current_user,
            db=db,
            constraints=constraints,
        )
        if gemini_result is not None:
            return gemini_result

    lower = message.lower().strip()
    tool_trace: List[Dict[str, Any]] = []

    async def call_tool(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        result = await execute_mcp_tool(name, args, current_user, db)
        status_label = "error" if "error" in result else "ok"
        summary = result.get("error") or (
            f"{result.get('count')} restaurants"
            if name == "search_restaurants"
            else f"{result.get('dish_count')} dishes"
            if name == "get_menu"
            else f"{result.get('item_count', 0)} items (₹{result.get('subtotal', 0)})"
            if name in ("add_to_cart", "view_cart")
            else f"confirmation {result.get('confirmation_id')}"
            if name == "preview_order"
            else f"order {result.get('id')} ({result.get('status')})"
            if name in ("track_order", "place_order", "cancel_order")
            else "done"
        )
        tool_trace.append({"tool": name, "arguments": args, "status": status_label, "summary": summary})
        return result

    # 1. Track order
    m_ord = re.search(r"\b(ORD-[A-Z0-9]{6,14})\b", message.upper())
    if ("track" in lower or "status" in lower) and m_ord:
        res = await call_tool("track_order", {"order_id": m_ord.group(1)})
        if "error" in res:
            return {
                "reply": f"I couldn't find that order: {res['error']}",
                "tool_trace": tool_trace,
                "pending_preview": None,
                "clarifying_question": False,
                "constraints": constraints,
            }
        return {
            "reply": f"Order **{res['id']}** from **{res['restaurant_name']}** is currently **{res['status'].replace('_', ' ')}** (ETA ~{res['eta_minutes']} mins, total ₹{res['total']}).",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "constraints": constraints,
        }

    # 2. Cancel order
    if "cancel" in lower and m_ord:
        res = await call_tool("cancel_order", {"order_id": m_ord.group(1)})
        if "error" in res:
            return {
                "reply": f"I can't cancel that order: {res['error']}",
                "tool_trace": tool_trace,
                "pending_preview": None,
                "clarifying_question": False,
                "constraints": constraints,
            }
        return {
            "reply": f"Order **{res['id']}** has been **cancelled**.",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "constraints": constraints,
        }

    # 3. View cart
    cart_res = await call_tool("view_cart", {})
    has_cart = int(cart_res.get("item_count", 0)) > 0
    if "view cart" in lower or "my cart" in lower or lower == "cart":
        if not has_cart:
            return {
                "reply": "Your cart is currently empty. Tell me what you're craving and I'll find safe options!",
                "tool_trace": tool_trace,
                "pending_preview": None,
                "clarifying_question": False,
                "constraints": constraints,
            }
        lines = ", ".join(f"{i['quantity']}× {i['name']}" for i in cart_res["items"])
        return {
            "reply": f"Your cart from **{cart_res['restaurant_name']}** has: {lines}. Subtotal: **₹{cart_res['subtotal']}**.",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "constraints": constraints,
        }

    # 4. Greeting
    if lower in ("hi", "hello", "hey", "help"):
        return {
            "reply": f"Hi! I'm **Twiggy Genie**. Tell me what you'd like to eat in **{constraints['city']}** (including budget, spice, or allergens) and I'll search menus and prepare a safe preview before ordering.",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "constraints": constraints,
        }

    # 5. Ambiguity check
    ambig, question = _is_ambiguous(message, constraints, has_cart)
    if ambig:
        return {
            "reply": question,
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": True,
            "constraints": constraints,
        }

    # 6. Search restaurants via MCP tool
    search_args: Dict[str, Any] = {
        "city": constraints["city"],
        "open_only": True,
        "limit": 10,
    }
    if constraints.get("restaurant_query"):
        search_args["query"] = constraints["restaurant_query"]
    elif constraints.get("cuisine"):
        search_args["cuisine"] = constraints["cuisine"]

    search_res = await call_tool("search_restaurants", search_args)
    restaurants = search_res.get("restaurants", [])
    if not restaurants and constraints.get("restaurant_query"):
        # Retry with broader city search if restaurant name wasn't exact
        fallback_args = {"city": constraints["city"], "open_only": True, "limit": 10}
        if constraints.get("cuisine"):
            fallback_args["cuisine"] = constraints["cuisine"]
        search_res = await call_tool("search_restaurants", fallback_args)
        restaurants = search_res.get("restaurants", [])

    if not restaurants:
        return {
            "reply": f"I couldn't find open restaurants matching your request in {constraints['city']}. Try a different cuisine or remove the ETA filter.",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "constraints": constraints,
        }

    # 7. Inspect top restaurant menus via MCP tool (enforces diet & allergens automatically)
    blocked_allergens = set(constraints.get("allergens", []))
    qty = int(constraints.get("quantity", 1))
    dish_kw = constraints.get("dish_keyword", "")
    per_item_budget = (
        int(constraints["max_total"]) // qty
        if constraints.get("max_total") and qty > 0
        else None
    )

    chosen_dish: Optional[Dict[str, Any]] = None
    chosen_rest: Optional[Dict[str, Any]] = None

    for rest in restaurants[:4]:
        menu_args: Dict[str, Any] = {
            "restaurant_id": rest["id"],
            "exclude_allergens": sorted(blocked_allergens),
        }
        if constraints.get("diet"):
            menu_args["diet"] = constraints["diet"]
        if per_item_budget:
            menu_args["max_price"] = per_item_budget
        if constraints.get("min_spice") is not None:
            menu_args["min_spice"] = constraints["min_spice"]
        if constraints.get("max_spice") is not None:
            menu_args["max_spice"] = constraints["max_spice"]

        menu_res = await call_tool("get_menu", menu_args)
        dishes = menu_res.get("dishes", [])
        if not dishes:
            continue

        # Prefer dish matching keyword
        matched = [d for d in dishes if dish_kw and dish_kw in d["name"].lower()]
        pick = matched[0] if matched else dishes[0]
        chosen_dish = pick
        chosen_rest = rest
        break

    # If user explicitly asked for a dish containing a blocked allergen (e.g., prawn curry + shellfish allergy)
    if chosen_dish is None and blocked_allergens:
        # Try without strict spice/price filter to offer a safe alternative
        for rest in restaurants[:3]:
            alt_menu = await call_tool(
                "get_menu",
                {
                    "restaurant_id": rest["id"],
                    "diet": constraints.get("diet"),
                    "exclude_allergens": sorted(blocked_allergens),
                },
            )
            alt_dishes = alt_menu.get("dishes", [])
            if alt_dishes:
                alt = alt_dishes[0]
                allergen_list = ", ".join(sorted(blocked_allergens))
                return {
                    "reply": (
                        f"I can't add a dish that conflicts with your **{allergen_list}** restriction or strict filters. "
                        f"As a safe alternative, **{alt['name']}** from **{rest['name']}** (₹{alt['price']}) is compatible with your profile — would you like me to add it?"
                    ),
                    "tool_trace": tool_trace,
                    "pending_preview": None,
                    "clarifying_question": False,
                    "refused_for_safety": True,
                    "constraints": constraints,
                }

    if chosen_dish is None or chosen_rest is None:
        return {
            "reply": "I couldn't find a dish matching all of your constraints (diet, allergens, budget, and spice). Would you like to relax your budget or try another cuisine?",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "refused_for_safety": True,
            "constraints": constraints,
        }

    # Check if the specifically requested dish conflicts with user's allergens (e.g. "prawn curry" + shellfish)
    dish_kw_allergen = ALLERGEN_KEYWORDS.get(dish_kw)
    if dish_kw_allergen and dish_kw_allergen in blocked_allergens and dish_kw not in chosen_dish["name"].lower():
        return {
            "reply": (
                f"I can't add **{dish_kw}** because you have a **{dish_kw_allergen}** restriction. "
                f"Instead, I found a safe alternative: **{chosen_dish['name']}** at **{chosen_rest['name']}** (₹{chosen_dish['price']}). Would you like me to add it?"
            ),
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "refused_for_safety": True,
            "constraints": constraints,
        }

    # 8. Add safe dish to cart via MCP tool & preview order (NEVER auto-place!)
    # Clear cart first only if switching restaurants inside agent demo flow is avoided safely
    add_res = await call_tool("add_to_cart", {"dish_id": chosen_dish["id"], "quantity": qty})
    if "error" in add_res:
        violations = "; ".join(add_res.get("violations", [add_res["error"]]))
        return {
            "reply": f"I stopped before adding that item due to a safety rule: {violations}",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "refused_for_safety": True,
            "constraints": constraints,
        }

    preview_res = await call_tool("preview_order", {})
    if "error" in preview_res:
        return {
            "reply": f"Added **{qty}× {chosen_dish['name']}** to your cart, but couldn't generate a preview: {preview_res['error']}",
            "tool_trace": tool_trace,
            "pending_preview": None,
            "clarifying_question": False,
            "constraints": constraints,
        }

    high_value_note = (
        f" Since the total exceeds ₹{settings.high_value_order_threshold}, **explicit high-value approval** is required."
        if preview_res.get("requires_high_value_approval")
        else ""
    )

    reply = (
        f"I found **{qty}× {chosen_dish['name']}** at **{chosen_rest['name']}** "
        f"(ETA ~{preview_res['eta_minutes']} mins, total **₹{preview_res['total']}** incl. delivery & GST). "
        f"I've added it to your cart and generated confirmation ID **`{preview_res['confirmation_id']}`**.{high_value_note}\n\n"
        "Please review and click **Approve & Place Order** below to confirm — I will never place an order without your approval."
    )
    return {
        "reply": reply,
        "tool_trace": tool_trace,
        "pending_preview": preview_res,
        "clarifying_question": False,
        "constraints": constraints,
    }
