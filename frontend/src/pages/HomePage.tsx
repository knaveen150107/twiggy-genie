import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  UtensilsCrossed,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { CITIES, type Restaurant } from '../types';
import { CuisineRail } from '../components/CuisineRail';
import { RestaurantCard } from '../components/RestaurantCard';
import { FloatingFoodBg } from '../components/FloatingFoodBg';

export function HomePage() {
  const { city, setCity, filters, setFilters, clearFilters, user, navigate } = useApp();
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
        limit: 60,
      });
      setRestaurants(res.items);
    } catch (err) {
      setApiError(
        err instanceof ApiError
          ? err.message
          : 'Could not reach the Commerce API on port 8000. Make sure FastAPI is running.',
      );
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  }, [city, filters]);

  useEffect(() => {
    const t = window.setTimeout(loadRestaurants, 180);
    return () => window.clearTimeout(t);
  }, [loadRestaurants]);

  const scrollToRestaurants = () => {
    if (!user) {
      navigate('/profile');
      return;
    }
    document.getElementById('restaurants-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const hasActiveFilters = Boolean(
    filters.cuisine ||
      filters.q ||
      filters.openOnly ||
      filters.minRating !== undefined ||
      filters.maxEta !== undefined ||
      filters.maxPriceBand !== undefined,
  );

  return (
    <div className="bg-white">
      {/* Vibrant orange hero filling the full screen when logged out */}
      <section
        className={`relative flex items-center overflow-hidden bg-gradient-to-br from-[#ff7a18] via-[#ff6501] to-[#e64c00] text-white ${
          user ? 'py-10 sm:py-14' : 'min-h-[calc(100dvh-76px)] py-10 sm:py-12'
        }`}
      >
        <FloatingFoodBg />
        <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          {/* Left column */}
          <div className="text-center lg:col-span-6 lg:text-left">
            <span className="inline-flex items-center rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
              Food Ordering Made Simple
            </span>

            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-white sm:mt-6 sm:text-6xl lg:text-[64px] lg:leading-[1.06]">
              Order Food
              <br />
              Delivered <span className="text-[#0a0a0c]">Fresh</span>
            </h1>

            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-white/90 sm:mt-5 sm:text-lg lg:mx-0">
              Tell us what you&apos;re craving, discover great restaurants across 6 cities, and get
              it delivered fresh to your doorstep.
            </p>

            {/* Primary CTA buttons */}
            <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5 lg:justify-start">
              <button
                type="button"
                onClick={() => navigate('/genie')}
                className="inline-flex items-center justify-center rounded-full bg-white px-7 py-3.5 text-sm font-bold text-[#0a0a0c] transition-all duration-200 hover:bg-[#0a0a0c] hover:text-white sm:px-8 sm:py-4"
              >
                Order with Genie
              </button>
              <button
                type="button"
                onClick={scrollToRestaurants}
                className="inline-flex items-center justify-center rounded-full border border-white/70 bg-transparent px-7 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-white hover:text-[#ff6501] sm:px-8 sm:py-4"
              >
                Browse Restaurants
              </button>
            </div>

            {/* Trust strip matching reference */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-white/95 sm:mt-9 sm:gap-8 sm:text-sm lg:justify-start">
              <span className="inline-flex items-center gap-2">
                <UtensilsCrossed className="h-4 w-4 text-white" />
                Verified Kitchens
              </span>
              <span className="inline-flex items-center gap-2">
                <Zap className="h-4 w-4 text-white" />
                Fast Delivery
              </span>
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-white" />
                Secure &amp; Reliable
              </span>
            </div>
          </div>

          {/* Right column: Large spinning wooden Indian thali platter */}
          <div className="thali-stage relative flex items-center justify-center py-2 lg:col-span-6 lg:py-0">
            {/* Soft warm white glow */}
            <div className="pointer-events-none absolute h-[280px] w-[280px] rounded-full bg-white/20 blur-3xl sm:h-[480px] sm:w-[480px] lg:h-[600px] lg:w-[600px]" />
            {/* Counter-rotating subtle dashed ring */}
            <div className="animate-ring-spin pointer-events-none absolute h-[290px] w-[290px] rounded-full border border-dashed border-white/45 sm:h-[495px] sm:w-[495px] lg:h-[615px] lg:w-[615px]" />
            {/* Solid soft inner ring */}
            <div className="pointer-events-none absolute h-[270px] w-[270px] rounded-full ring-2 ring-white/35 sm:h-[460px] sm:w-[460px] lg:h-[580px] lg:w-[580px]" />
            {/* Cropped circular wooden thali platter spinning seamlessly */}
            <div className="relative h-[255px] w-[255px] overflow-hidden rounded-full bg-white shadow-[0_32px_75px_-14px_rgba(0,0,0,0.42)] sm:h-[440px] sm:w-[440px] lg:h-[560px] lg:w-[560px]">
              <img
                src="/images/thali-hero.jpg"
                alt="Overhead wooden Indian thali platter with biryani, butter chicken, pulao, paneer, noodles, idli, gulab jamun, and salad"
                fetchPriority="high"
                className="animate-thali-spin h-full w-full rounded-full object-cover"
              />
              {/* Subtle stationary overhead studio lighting & depth vignette */}
              <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.16),transparent_48%,rgba(0,0,0,0.22)_100%)]" />
            </div>

            {/* Realistic visible curling steam rising from the hot dishes */}
            <div
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-visible"
              aria-hidden="true"
            >
              {/* Center biryani steam wisps */}
              <svg
                viewBox="0 0 60 120"
                className="steam-wisp steam-delay-1 absolute top-[20%] left-[44%] h-28 w-14 sm:h-36 sm:w-18"
                fill="none"
              >
                <path
                  d="M30 112 C14 88, 46 66, 28 40 C16 24, 34 12, 26 4"
                  stroke="rgba(255,255,255,0.88)"
                  strokeWidth="11"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                viewBox="0 0 60 120"
                className="steam-wisp steam-delay-2 absolute top-[18%] left-[48%] h-32 w-16 sm:h-40 sm:w-20"
                fill="none"
              >
                <path
                  d="M32 112 C48 84, 16 62, 34 36 C44 20, 22 10, 32 4"
                  stroke="rgba(255,255,255,0.82)"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
              </svg>
              {/* Left curry bowl steam */}
              <svg
                viewBox="0 0 60 120"
                className="steam-wisp steam-delay-3 absolute top-[26%] left-[30%] h-24 w-12 sm:h-32 sm:w-14"
                fill="none"
              >
                <path
                  d="M28 110 C12 84, 42 60, 26 36 C16 20, 32 10, 28 4"
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
              </svg>
              {/* Right paneer bowl steam */}
              <svg
                viewBox="0 0 60 120"
                className="steam-wisp steam-delay-4 absolute top-[28%] left-[58%] h-24 w-12 sm:h-32 sm:w-14"
                fill="none"
              >
                <path
                  d="M32 110 C46 82, 18 58, 34 34 C44 20, 26 10, 30 4"
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
              </svg>
              {/* Upper pulao bowl steam */}
              <svg
                viewBox="0 0 60 120"
                className="steam-wisp steam-delay-5 absolute top-[12%] left-[42%] h-24 w-12 sm:h-28 sm:w-14"
                fill="none"
              >
                <path
                  d="M30 110 C18 82, 42 58, 28 32 C18 18, 34 10, 30 4"
                  stroke="rgba(255,255,255,0.7)"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* Everything below the hero is shown only after login */}
      {user && (
        <>
          {/* Active safety profile bar */}
          <div className="border-y border-[#f0f0f2] bg-[#fafafa]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-center gap-2 text-[#52525b]">
                <ShieldCheck className="h-4 w-4 text-[#1ba672]" />
                <span>
                  Active profile: <strong className="text-[#0a0a0c]">{user.name}</strong>
                </span>
                {user.profile.diet && (
                  <span className="rounded-full bg-[#e6f7f0] px-2.5 py-0.5 font-bold text-[#1ba672] uppercase">
                    {user.profile.diet}
                  </span>
                )}
                {user.profile.allergens?.map((a) => (
                  <span
                    key={a}
                    className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700"
                  >
                    No {a.replace('_', ' ')}
                  </span>
                ))}
                {user.profile.budget && (
                  <span className="rounded-full border border-[#e5e7eb] bg-white px-2.5 py-0.5 font-semibold text-[#27272a]">
                    Budget ₹{user.profile.budget}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="font-bold text-[#ff6501] hover:underline"
              >
                Manage Profile
              </button>
            </div>
          </div>

          {/* Explore Cuisines cards */}
          <CuisineRail
            selectedCuisine={filters.cuisine}
            onSelectCuisine={(c) => setFilters({ cuisine: c })}
            onViewAll={scrollToRestaurants}
          />

          {/* Main restaurant discovery section */}
          <main id="restaurants-section" className="mx-auto max-w-7xl px-4 pt-10 pb-20 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-t border-[#f0f0f2] pt-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0a0a0c]">
                {filters.cuisine
                  ? `${filters.cuisine} restaurants in ${city}`
                  : `Top restaurants in ${city}`}
              </h2>
              <p className="mt-0.5 text-sm text-[#52525b]">
                {loading ? 'Loading restaurants…' : `${restaurants.length} places found`}
              </p>
            </div>

            {/* Clean inline City + Search bar */}
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <label className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3.5 py-2 text-xs font-semibold text-[#0a0a0c]">
                <MapPin className="h-3.5 w-3.5 text-[#ff6501]" />
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  aria-label="Select city"
                  className="bg-transparent font-semibold focus:outline-none"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#71717a]" />
                <input
                  type="search"
                  value={filters.q}
                  onChange={(e) => setFilters({ q: e.target.value })}
                  placeholder="Search restaurants or cuisines..."
                  className="w-full rounded-full border border-[#e5e7eb] bg-[#fafafa] py-2 pr-4 pl-9 text-xs text-[#0a0a0c] placeholder-[#71717a] focus:border-[#0a0a0c] focus:bg-white focus:outline-none sm:w-64"
                />
              </div>
            </div>
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilters({ openOnly: !filters.openOnly })}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                filters.openOnly
                  ? 'border-[#0a0a0c] bg-[#0a0a0c] text-white'
                  : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#0a0a0c]'
              }`}
            >
              Open Now
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters({ minRating: filters.minRating === 4.0 ? undefined : 4.0 })
              }
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                filters.minRating === 4.0
                  ? 'border-[#1ba672] bg-[#1ba672] text-white'
                  : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#1ba672]'
              }`}
            >
              <Star className="h-3 w-3 fill-current" />
              Ratings 4.0+
            </button>

            <button
              type="button"
              onClick={() => setFilters({ maxEta: filters.maxEta === 35 ? undefined : 35 })}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                filters.maxEta === 35
                  ? 'border-[#ff6501] bg-[#fff3ec] text-[#ff6501]'
                  : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#ff6501]'
              }`}
            >
              <Clock className="h-3 w-3" />
              Fast Delivery ≤ 35m
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters({ maxPriceBand: filters.maxPriceBand === 1 ? undefined : 1 })
              }
              className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                filters.maxPriceBand === 1
                  ? 'border-[#ff6501] bg-[#fff3ec] text-[#ff6501]'
                  : 'border-[#e5e7eb] bg-white text-[#27272a] hover:border-[#ff6501]'
              }`}
            >
              Budget Friendly
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-[#ff6501] hover:bg-[#fff3ec]"
              >
                <X className="h-3 w-3" />
                Clear all
              </button>
            )}
          </div>
        </div>

        <div className="mt-6">
          {apiError ? (
            <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-amber-600" />
              <h3 className="mt-3 font-display text-lg font-bold text-[#0a0a0c]">
                Backend API not connected yet
              </h3>
              <p className="mx-auto mt-1 max-w-lg text-sm text-[#52525b]">{apiError}</p>
              <button
                type="button"
                onClick={loadRestaurants}
                className="mt-5 rounded-full bg-[#0a0a0c] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#27272a]"
              >
                Retry Connection
              </button>
            </div>
          ) : loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-[#52525b]">
              <Loader2 className="h-8 w-8 animate-spin text-[#ff6501]" />
              <p className="mt-3 text-sm font-medium">Finding great food in {city}…</p>
            </div>
          ) : restaurants.length === 0 ? (
            <div className="rounded-3xl border border-[#e5e7eb] bg-[#fafafa] p-12 text-center">
              <h3 className="font-display text-lg font-bold text-[#0a0a0c]">
                No restaurants matched your filters
              </h3>
              <p className="mt-1 text-sm text-[#52525b]">
                Try clearing a filter or switching to another city.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-full bg-[#0a0a0c] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#27272a]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {restaurants.map((r) => (
                <RestaurantCard
                  key={r.id}
                  restaurant={r}
                  onSelect={(rest) => navigate(`/restaurant/${rest.id}`)}
                />
              ))}
            </div>
          )}
        </div>
      </main>
        </>
      )}
    </div>
  );
}
