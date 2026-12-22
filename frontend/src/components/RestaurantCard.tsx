import { Clock, MapPin, Star } from 'lucide-react';
import type { Restaurant } from '../types';
import { getCuisineImage, getPriceBandLabel, getPromoBadge } from '../lib/images';

interface RestaurantCardProps {
  restaurant: Restaurant;
  onSelect: (restaurant: Restaurant) => void;
}

export function RestaurantCard({ restaurant, onSelect }: RestaurantCardProps) {
  const promo = getPromoBadge(restaurant.id, restaurant.price_band, restaurant.is_open);

  return (
    <button
      type="button"
      onClick={() => onSelect(restaurant)}
      className="group flex w-full flex-col overflow-hidden rounded-2xl text-left transition-transform duration-200 hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5200]"
    >
      {/* Food image with Swiggy-style bottom scrim & offer badge */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#f1f1f3] shadow-sm">
        <img
          src={getCuisineImage(restaurant.cuisine)}
          alt={`${restaurant.name} — ${restaurant.cuisine}`}
          loading="lazy"
          className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
            restaurant.is_open ? '' : 'grayscale opacity-75'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

        {/* Offer / status overlay */}
        <div className="absolute right-3 bottom-2.5 left-3 flex items-end justify-between gap-2">
          <span
            className={`font-display text-base font-extrabold tracking-tight uppercase drop-shadow sm:text-lg ${
              restaurant.is_open ? 'text-white' : 'text-[#ffd0c2]'
            }`}
          >
            {promo}
          </span>
        </div>

        {/* Closed pill */}
        {!restaurant.is_open && (
          <span className="absolute top-2.5 left-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase backdrop-blur-sm">
            Closed
          </span>
        )}
      </div>

      {/* Card body */}
      <div className="px-1 pt-3 pb-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate font-display text-[17px] font-bold text-[#02060c] group-hover:text-[#ff5200]">
            {restaurant.name}
          </h3>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#1ba672] px-1.5 py-0.5 text-xs font-bold text-white">
            <Star className="h-3 w-3 fill-white" />
            {restaurant.rating.toFixed(1)}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-[#3d4152]">
          {restaurant.eta_minutes != null && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#1ba672]" />
              {restaurant.eta_minutes} mins
            </span>
          )}
          <span className="text-[#c5c7ce]">•</span>
          <span>{getPriceBandLabel(restaurant.price_band)}</span>
        </div>

        <p className="mt-1 truncate text-xs text-[#686b78]">
          {restaurant.cuisine}
        </p>

        <div className="mt-1 flex items-center gap-1 text-xs text-[#8b8f9c]">
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">
            {restaurant.city}
            {restaurant.distance_km != null ? ` · ${restaurant.distance_km.toFixed(1)} km` : ''}
          </span>
        </div>
      </div>
    </button>
  );
}
