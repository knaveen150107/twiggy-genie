"""Backend-enforced commerce safety guardrails (diet, allergens, restaurant status, quantity)."""

from __future__ import annotations

from typing import Any, Dict, List

from app.models import normalize_allergens, normalize_diet


def is_dish_diet_compatible(dish: Dict[str, Any], diet: str | None) -> bool:
    if not diet:
        return True
    norm_diet = normalize_diet(diet)
    veg_type = str(dish.get("veg_type", "")).lower()
    jain_friendly = bool(dish.get("jain_friendly", False))

    if norm_diet == "jain":
        return veg_type == "veg" and jain_friendly
    if norm_diet == "veg":
        return veg_type == "veg"
    if norm_diet == "egg":
        return veg_type in {"veg", "egg"}
    # nonveg allows everything
    return True


def find_allergen_conflicts(dish: Dict[str, Any], user_allergens: List[str] | None) -> List[str]:
    if not user_allergens:
        return []
    dish_allergens = set(normalize_allergens(dish.get("allergens", [])))
    blocked = set(normalize_allergens(user_allergens))
    return sorted(dish_allergens & blocked)


def validate_cart_addition(
    restaurant: Dict[str, Any],
    dish: Dict[str, Any],
    user_profile: Dict[str, Any],
    quantity: int,
    existing_restaurant_id: str | None = None,
) -> List[str]:
    """Return a list of human-readable guardrail violation messages (empty if valid)."""
    errors: List[str] = []

    if quantity < 1 or quantity > 20:
        errors.append(f"Quantity must be between 1 and 20 (received {quantity}).")

    if not restaurant.get("is_open", False):
        errors.append(f"Restaurant '{restaurant.get('name', restaurant.get('_id'))}' is currently closed and cannot accept orders.")

    if existing_restaurant_id and existing_restaurant_id != restaurant.get("_id"):
        errors.append(
            f"Cart already contains items from restaurant '{existing_restaurant_id}'. "
            "Clear the cart before adding items from a different restaurant."
        )

    diet = user_profile.get("diet")
    if diet and not is_dish_diet_compatible(dish, diet):
        errors.append(
            f"Dish '{dish.get('name')}' (veg_type={dish.get('veg_type')}, "
            f"jain_friendly={dish.get('jain_friendly')}) violates dietary restriction '{diet}'."
        )

    conflicts = find_allergen_conflicts(dish, user_profile.get("allergens", []))
    if conflicts:
        errors.append(
            f"Dish '{dish.get('name')}' contains restricted allergen(s): {', '.join(conflicts)}."
        )

    return errors
