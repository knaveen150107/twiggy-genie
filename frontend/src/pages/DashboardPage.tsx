import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  LocateFixed,
  Loader2,
  MapPin,
  Search,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { getCuisineImage } from '../lib/images';
import { CITIES, CUISINES, type Restaurant } from '../types';
import { RestaurantCard } from '../components/RestaurantCard';

export function DashboardPage() {
  const {
    user,
    cart,
    city,
    setCity,
    userCoords,
    locating,
    detectCurrentLocation,
    filters,
    setFilters,
    clearFilters,
    navigate,
  } = useApp();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await api.getRestaurants({
        city,
        cuisine: filters.cuisine || undefined,
        q: filters.q.trim() || undefined,
        is_open: filters.openOnly ? true : undefined,
        min_rating: filters.minRating,
        max_eta_minutes: filters.maxEta,
        max_price_band: filters.maxPriceBand,
        lat: userCoords?.lat,
        lng: userCoords?.lng,
        limit: 60,
      });
      setRestaurants(res.items);
    } catch (err) {
      setApiError(
        err instanceof ApiError
          ? err.message
          : 'Could not reach the Commerce API. Please try again.',
      );
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  }, [city, filters, userCoords]);

  useEffect(() => {
    const t = window.setTimeout(loadRestaurants, 180);
    return () => window.clearTimeout(t);
  }, [loadRestaurants]);

  const featured = useMemo(() => {
    const open = restaurants.filter((r) => r.is_open);
    const pool = open.length ? open : restaurants;
    return pool.slice().sort((a, b) => b.rating - a.rating)[0] ?? null;
  }, [restaurants]);

  const fastest = useMemo(() => {
    const open = restaurants.filter((r) => r.is_open && r.id !== featured?.id && r.eta_minutes != null);
    return open.slice().sort((a, b) => (a.eta_minutes ?? 999) - (b.eta_minutes ?? 999))[0] ?? null;
  }, [restaurants, featured]);

  const hasActiveFilters = Boolean(
    filters.cuisine ||
      filters.q ||
      filters.openOnly ||
      filters.minRating !== undefined ||
      filters.maxEta !== undefined ||
      filters.maxPriceBand !== undefined,
  );

  return (
    <div className="min-h-[calc(100dvh-76px)] bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-7 pb-20 sm:px-6 lg:px-8">
        {/* Clean editorial location + search header */}
        <div className="flex flex-col gap-4 border-b border-[#f0f0f2] pb-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#6b7280]">
              <MapPin className="h-3.5 w-3.5 text-[#ff6501]" />
              <span>Delivering to</span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Select city"
                className="cursor-pointer bg-transparent font-bold text-[#0a0a0c] underline decoration-[#ff6501] decoration-2 underline-offset-4 focus:outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={locating}
                onClick={detectCurrentLocation}
                className="ml-1 inline-flex items-center gap-1 rounded-full border border-[#e5e7eb] bg-[#fafafa] px-2.5 py-1 text-[11px] font-semibold text-[#0a0a0c] transition-colors hover:border-[#ff6501] hover:text-[#ff6501] disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <LocateFixed className="h-3 w-3 text-[#ff6501]" />
                )}
                {locating ? 'Locating…' : userCoords ? 'Update GPS' : 'Use current location'}
              </button>
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-[#0a0a0c] sm:text-3xl">
              {user?.name ? `Order now, ${user.name.split(' ')[0]}` : 'Order fresh nearby'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" />
              <input
                type="search"
                value={filters.q}
                onChange={(e) => setFilters({ q: e.target.value })}
                placeholder={`Search dishes or kitchens in ${city}`}
                className="w-full rounded-full border border-[#e5e7eb] bg-[#f8f8f9] py-2.5 pr-4 pl-10 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#0a0a0c] focus:bg-white focus:outline-none"
              />
            </div>

            {user?.profile.diet && (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="rounded-full border border-[#e5e7eb] px-3.5 py-2 text-xs font-semibold text-[#0a0a0c] transition-colors hover:border-[#0a0a0c]"
              >
                {user.profile.diet.toUpperCase()}
                {user.profile.allergens?.length
                  ? ` · No ${user.profile.allergens[0].replace('_', ' ')}`
                  : ''}
              </button>
            )}
          </div>
        </div>

        {/* Photography-first Editorial Spotlight (only when not actively searching) */}
        {!hasActiveFilters && featured && (
          <section className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Main Spotlight Restaurant Photo */}
            <button
              type="button"
              onClick={() => navigate(`/restaurant/${featured.id}`)}
              className="group relative h-56 overflow-hidden rounded-2xl bg-[#111] text-left sm:h-72 lg:col-span-8"
            >
              <img
                src={getCuisineImage(featured.cuisine)}
                alt={featured.name}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute right-4 bottom-4 left-4 flex flex-col items-start justify-between gap-2.5 text-white sm:right-6 sm:bottom-6 sm:left-6 sm:flex-row sm:items-end sm:gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold tracking-wider text-[#ff9b54] uppercase">
                    Top Rated in {city}
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-extrabold leading-tight sm:mt-1 sm:text-3xl">
                    {featured.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-white/85 sm:mt-1 sm:text-sm">
                    {featured.cuisine}
                    {featured.eta_minutes ? ` · ${featured.eta_minutes} mins` : ''}
                    {` · ${featured.rating.toFixed(1)} rating`}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0a0a0c] transition-colors group-hover:bg-[#ff6501] group-hover:text-white sm:px-4 sm:py-2">
                  Menu <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>

            {/* Right Slot: Live Cart OR Fastest Delivery Photo */}
            {cart && cart.item_count > 0 ? (
              <button
                type="button"
                onClick={() => navigate('/cart')}
                className="group flex h-64 flex-col justify-between rounded-2xl bg-[#0a0a0c] p-6 text-left text-white transition-colors hover:bg-[#17171b] sm:h-72 lg:col-span-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-white/70">
                    <span className="inline-flex items-center gap-1.5">
                      <ShoppingBag className="h-4 w-4 text-[#ff6501]" />
                      In your cart
                    </span>
                    <span>{cart.item_count} item{cart.item_count === 1 ? '' : 's'}</span>
                  </div>
                  <h3 className="mt-4 font-display text-xl font-extrabold leading-snug">
                    {cart.restaurant_name}
                  </h3>
                  <p className="mt-1 text-sm text-white/70">
                    {cart.eta ? `Est. ${cart.eta.total_eta_minutes} mins` : 'Ready for checkout'}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-white/15 pt-4">
                  <span className="font-display text-2xl font-extrabold">₹{cart.subtotal}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ff6501] px-4 py-2 text-xs font-bold text-white">
                    Checkout <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            ) : fastest ? (
              <button
                type="button"
                onClick={() => navigate(`/restaurant/${fastest.id}`)}
                className="group relative h-64 overflow-hidden rounded-2xl bg-[#111] text-left sm:h-72 lg:col-span-4"
              >
                <img
                  src={getCuisineImage(fastest.cuisine)}
                  alt={fastest.name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <div className="absolute right-5 bottom-5 left-5 text-white">
                  <p className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-emerald-300 uppercase">
                    <Clock className="h-3 w-3" />
                    Fastest · {fastest.eta_minutes} mins
                  </p>
                  <h3 className="mt-1 font-display text-xl font-extrabold">{fastest.name}</h3>
                  <p className="mt-0.5 text-xs text-white/80">{fastest.cuisine}</p>
                </div>
              </button>
            ) : null}
          </section>
        )}

        {/* Spacious Circular Cuisine Strip */}
        <section className="mt-9">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#0a0a0c]">
              Browse by cuisine
            </h2>
            {filters.cuisine && (
              <button
                type="button"
                onClick={() => setFilters({ cuisine: '' })}
                className="text-xs font-semibold text-[#ff6501] hover:underline"
              >
                Show all
              </button>
            )}
          </div>
          <div className="no-scrollbar flex gap-5 overflow-x-auto pb-2 sm:gap-7">
            {CUISINES.map((c) => {
              const active = filters.cuisine === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilters({ cuisine: active ? '' : c })}
                  className="group flex shrink-0 flex-col items-center gap-2 focus:outline-none"
                >
                  <div
                    className={`h-20 w-20 overflow-hidden rounded-full border-2 p-0.5 transition-all sm:h-24 sm:w-24 ${
                      active ? 'border-[#0a0a0c]' : 'border-transparent group-hover:border-[#e5e7eb]'
                    }`}
                  >
                    <img
                      src={getCuisineImage(c)}
                      alt={c}
                      loading="lazy"
                      className="h-full w-full rounded-full object-cover"
                    />
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      active ? 'text-[#0a0a0c] underline decoration-[#ff6501] decoration-2 underline-offset-4' : 'text-[#52525b] group-hover:text-[#0a0a0c]'
                    }`}
                  >
                    {c}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Minimal Filter Row + Restaurant Grid */}
        <section className="mt-10 border-t border-[#f0f0f2] pt-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-[#0a0a0c] sm:text-2xl">
                {filters.cuisine ? `${filters.cuisine} in ${city}` : `Restaurants in ${city}`}
              </h2>
              <p className="mt-0.5 text-xs text-[#6b7280]">
                {loading ? 'Updating list…' : `${restaurants.length} places available`}
              </p>
            </div>

            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setFilters({ openOnly: !filters.openOnly })}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                  filters.openOnly
                    ? 'border-[#0a0a0c] bg-[#0a0a0c] text-white'
                    : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#0a0a0c]'
                }`}
              >
                Open now
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilters({ minRating: filters.minRating === 4.0 ? undefined : 4.0 })
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                  filters.minRating === 4.0
                    ? 'border-[#0a0a0c] bg-[#0a0a0c] text-white'
                    : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#0a0a0c]'
                }`}
              >
                <Star className="h-3 w-3 fill-current" />
                4.0+
              </button>
              <button
                type="button"
                onClick={() => setFilters({ maxEta: filters.maxEta === 35 ? undefined : 35 })}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                  filters.maxEta === 35
                    ? 'border-[#0a0a0c] bg-[#0a0a0c] text-white'
                    : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#0a0a0c]'
                }`}
              >
                Under 35 min
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilters({ maxPriceBand: filters.maxPriceBand === 1 ? undefined : 1 })
                }
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                  filters.maxPriceBand === 1
                    ? 'border-[#0a0a0c] bg-[#0a0a0c] text-white'
                    : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#0a0a0c]'
                }`}
              >
                Budget
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#ff6501] hover:bg-[#fff3ec]"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {apiError ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
              <AlertCircle className="mx-auto h-9 w-9 text-amber-600" />
              <p className="mt-2 text-sm text-[#27272a]">{apiError}</p>
              <button
                type="button"
                onClick={loadRestaurants}
                className="mt-4 rounded-full bg-[#0a0a0c] px-5 py-2 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          ) : loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-[#6b7280]">
              <Loader2 className="h-7 w-7 animate-spin text-[#ff6501]" />
              <p className="mt-2.5 text-sm">Loading kitchens in {city}…</p>
            </div>
          ) : restaurants.length === 0 ? (
            <div className="rounded-2xl border border-[#e5e7eb] py-14 text-center">
              <h3 className="font-display text-lg font-bold text-[#0a0a0c]">No matches found</h3>
              <p className="mt-1 text-sm text-[#6b7280]">
                Try removing a filter or switching cities.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-full bg-[#0a0a0c] px-6 py-2.5 text-sm font-semibold text-white"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {restaurants.map((r) => (
                <RestaurantCard
                  key={r.id}
                  restaurant={r}
                  onSelect={(rest) => navigate(`/restaurant/${rest.id}`)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
