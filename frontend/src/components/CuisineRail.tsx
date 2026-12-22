import { ArrowRight } from 'lucide-react';
import { CUISINES } from '../types';
import { getCuisineImage } from '../lib/images';

interface CuisineRailProps {
  selectedCuisine: string;
  onSelectCuisine: (cuisine: string) => void;
  onViewAll?: () => void;
}

export function CuisineRail({
  selectedCuisine,
  onSelectCuisine,
  onViewAll,
}: CuisineRailProps) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 pb-4 sm:px-6 lg:px-8">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0a0a0c]">
          Explore Cuisines
        </h2>
        <button
          type="button"
          onClick={() => {
            onSelectCuisine('');
            onViewAll?.();
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0a0a0c] transition-colors hover:text-[#ff6501]"
        >
          View All
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-8">
        {CUISINES.map((cuisine) => {
          const active = selectedCuisine === cuisine;
          return (
            <button
              key={cuisine}
              type="button"
              onClick={() => {
                onSelectCuisine(active ? '' : cuisine);
                onViewAll?.();
              }}
              className={`group flex flex-col items-center rounded-2xl border p-3.5 transition-all focus:outline-none ${
                active
                  ? 'border-[#ff6501] bg-[#fff8f3] shadow-sm'
                  : 'border-[#f0f0f2] bg-white hover:-translate-y-0.5 hover:border-[#e5e7eb] hover:shadow-md'
              }`}
            >
              <div className="h-16 w-16 overflow-hidden rounded-2xl bg-[#f7f7f8] sm:h-18 sm:w-18">
                <img
                  src={getCuisineImage(cuisine)}
                  alt={cuisine}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <span
                className={`mt-2.5 text-xs font-bold tracking-tight transition-colors ${
                  active ? 'text-[#ff6501]' : 'text-[#0a0a0c]'
                }`}
              >
                {cuisine}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
