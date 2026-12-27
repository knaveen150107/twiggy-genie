import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { getCuisineImage, getDishImage, getPriceBandLabel } from '../lib/images';
import { ALLERGEN_OPTIONS, type Dish, type Restaurant } from '../types';
import { VegBadge } from '../components/VegBadge';

interface RestaurantPageProps {
  restaurantId: string;
}

export function RestaurantPage({ restaurantId }: RestaurantPageProps) {
  const { user, cart, addToCart, updateCartQty, navigate } = useApp();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dietFilter, setDietFilter] = useState<string>(user?.profile?.diet || '');
  const [excludeAllergen, setExcludeAllergen] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [busyDishId, setBusyDishId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const allergens = Array.from(
      new Set([
        ...(user?.profile?.allergens || []),
        ...(excludeAllergen ? [excludeAllergen] : []),
      ]),
    );

    api
      .getMenu(restaurantId, {
        diet: dietFilter || undefined,
        exclude_allergens: allergens.length ? allergens : undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
      })
      .then((res) => {
        if (!cancelled) {
          setRestaurant(res.restaurant);
          setDishes(res.dishes);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load restaurant menu');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [restaurantId, dietFilter, excludeAllergen, maxPrice, user?.profile?.allergens]);

  const getCartQty = (dishId: string) =>
    cart?.items.find((i) => i.dish_id === dishId)?.quantity ?? 0;

  const handleAction = async (dish: Dish, nextQty: number) => {
    setBusyDishId(dish.id);
    try {
      if (nextQty === 0) await updateCartQty(dish.id, 0);
      else if (getCartQty(dish.id) === 0) await addToCart(dish);
      else await updateCartQty(dish.id, nextQty);
    } finally {
      setBusyDishId(null);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mb-4 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-[#686b78] hover:bg-[#f4f4f5] hover:text-[#02060c]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to restaurants
      </button>

      {loading && !restaurant ? (
        <div className="flex flex-col items-center justify-center py-24 text-[#686b78]">
          <Loader2 className="h-8 w-8 animate-spin text-[#ff5200]" />
          <p className="mt-3 text-sm font-medium">Loading menu…</p>
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-700">
          {error}
        </div>
      ) : restaurant ? (
        <>
          {/* Restaurant Hero Card */}
          <div className="relative overflow-hidden rounded-3xl bg-[#1c1c1e] shadow-lg">
            <img
              src={getCuisineImage(restaurant.cuisine)}
              alt={restaurant.name}
              className={`h-56 w-full object-cover sm:h-64 ${restaurant.is_open ? '' : 'grayscale opacity-70'}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
            <div className="absolute right-4 bottom-4 left-4 text-white sm:right-6 sm:bottom-6 sm:left-6">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-extrabold tracking-tight sm:text-4xl">
                  {restaurant.name}
                </h1>
                {!restaurant.is_open && (
                  <span className="rounded-md bg-[#e43b4f] px-2.5 py-0.5 text-xs font-bold uppercase">
                    Closed
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-white/90">
                {restaurant.cuisine} · {getPriceBandLabel(restaurant.price_band)} · {restaurant.open_hours}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 rounded-md bg-[#1ba672] px-2 py-1 text-white">
                  <Star className="h-3.5 w-3.5 fill-white" />
                  {restaurant.rating.toFixed(1)}
                </span>
                {restaurant.eta_minutes != null && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 backdrop-blur-sm">
                    <Clock className="h-3.5 w-3.5" />
                    {restaurant.eta_minutes} mins
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-white/85">
                  <MapPin className="h-3.5 w-3.5" />
                  {restaurant.city}
                  {restaurant.distance_km != null ? ` (${restaurant.distance_km.toFixed(1)} km)` : ''}
                </span>
              </div>
            </div>
          </div>

          {!restaurant.is_open && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              This restaurant is currently closed. Backend guardrails reject cart additions for closed outlets.
            </div>
          )}

          {/* Filters */}
          <div className="no-scrollbar mt-5 flex flex-nowrap items-center gap-2 overflow-x-auto rounded-2xl border border-[#e9e9eb] bg-white p-2.5 sm:mt-6 sm:flex-wrap sm:overflow-visible sm:p-3">
            {(['', 'veg', 'jain', 'egg'] as const).map((d) => {
              const active = dietFilter === d;
              return (
                <button
                  key={d || 'all'}
                  type="button"
                  onClick={() => setDietFilter(d)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#ff5200] bg-[#fff3ec] text-[#ff5200]'
                      : 'border-[#d4d5d9] bg-white text-[#3d4152] hover:bg-[#f4f4f5]'
                  }`}
                >
                  {d === '' ? 'All' : d === 'veg' ? 'Pure Veg' : d === 'jain' ? 'Jain Friendly' : 'Egg OK'}
                </button>
              );
            })}

            <select
              value={excludeAllergen}
              onChange={(e) => setExcludeAllergen(e.target.value)}
              aria-label="Exclude allergen"
              className="rounded-full border border-[#d4d5d9] bg-white px-3 py-1.5 text-xs font-semibold text-[#3d4152] focus:border-[#ff5200] focus:outline-none"
            >
              <option value="">Exclude allergen…</option>
              {ALLERGEN_OPTIONS.map((a) => (
                <option key={a} value={a}>
                  No {a.replace('_', ' ')}
                </option>
              ))}
            </select>

            <select
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              aria-label="Max dish price"
              className="rounded-full border border-[#d4d5d9] bg-white px-3 py-1.5 text-xs font-semibold text-[#3d4152] focus:border-[#ff5200] focus:outline-none"
            >
              <option value="">Any price</option>
              <option value="200">Under ₹200</option>
              <option value="350">Under ₹350</option>
              <option value="500">Under ₹500</option>
            </select>

            <span className="ml-auto text-xs font-semibold text-[#686b78]">
              {dishes.length} dish{dishes.length === 1 ? '' : 'es'}
            </span>
          </div>

          {/* Menu list */}
          <div className="mt-4 divide-y divide-[#e9e9eb] rounded-3xl border border-[#e9e9eb] bg-white px-5">
            {loading ? (
              <div className="py-12 text-center">
                <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#ff5200]" />
              </div>
            ) : dishes.length === 0 ? (
              <div className="py-14 text-center">
                <p className="font-display text-base font-bold text-[#02060c]">
                  No dishes match these filters
                </p>
                <p className="mt-1 text-sm text-[#686b78]">
                  Try relaxing your diet, allergen, or price filter.
                </p>
              </div>
            ) : (
              dishes.map((dish) => {
                const qty = getCartQty(dish.id);
                const isBusy = busyDishId === dish.id;
                return (
                  <div key={dish.id} className="flex items-start justify-between gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <VegBadge type={dish.veg_type} />
                        {dish.jain_friendly && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 uppercase">
                            Jain
                          </span>
                        )}
                        {dish.spice_level >= 3 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#ff5200]">
                            <Flame className="h-3 w-3 fill-[#ff5200]" />
                            {dish.spice_level}/5
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 font-display text-base font-bold text-[#02060c]">
                        {dish.name}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-sm font-semibold text-[#02060c]">
                        <span>₹{dish.price}</span>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1ba672]">
                          <Star className="h-3 w-3 fill-[#1ba672]" />
                          {dish.rating.toFixed(1)}
                        </span>
                        <span className="text-xs font-normal text-[#686b78]">
                          {dish.prep_minutes} min prep
                        </span>
                      </div>
                      {dish.allergens.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {dish.allergens.map((a) => (
                            <span
                              key={a}
                              className="rounded-md bg-[#f4f4f5] px-2 py-0.5 text-[10px] font-medium text-[#686b78]"
                            >
                              Contains {a.replace('_', ' ')}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-center">
                      <div className="relative h-24 w-28 overflow-hidden rounded-xl bg-[#f4f4f5]">
                        <img
                          src={getDishImage(dish.name, restaurant.cuisine)}
                          alt={dish.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="z-10 -mt-4">
                        {qty === 0 ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(dish, 1)}
                            className="inline-flex h-8 w-22 items-center justify-center rounded-lg border border-[#d4d5d9] bg-white text-xs font-extrabold tracking-wide text-[#1ba672] shadow-sm transition-colors hover:bg-[#f0fdf4] disabled:opacity-50"
                          >
                            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'ADD'}
                          </button>
                        ) : (
                          <div className="inline-flex h-8 w-24 items-center justify-between rounded-lg bg-[#1ba672] px-2 text-white shadow-sm">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(dish, qty - 1)}
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-extrabold">{qty}</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(dish, qty + 1)}
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : null}

      {/* Floating View Cart bar */}
      {cart && cart.item_count > 0 && (
        <div className="fixed right-4 bottom-5 left-4 z-30 mx-auto max-w-2xl">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="flex w-full items-center justify-between rounded-2xl bg-[#1ba672] px-5 py-3.5 text-white shadow-xl transition-transform hover:scale-[1.01]"
          >
            <div className="text-left">
              <p className="text-xs font-bold uppercase tracking-wide">
                {cart.item_count} item{cart.item_count === 1 ? '' : 's'} · ₹{cart.subtotal}
              </p>
              <p className="text-[11px] text-white/90">{cart.restaurant_name}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold">
              VIEW CART
              <ShoppingBag className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}
    </main>
  );
}
