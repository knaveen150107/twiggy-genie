import { ArrowRight, UtensilsCrossed } from 'lucide-react';
import { useApp } from '../context/AppContext';

const QUICK_INTENTS = [
  {
    label: 'Spicy South Indian under 35m',
    hint: 'Filters open South Indian restaurants with fast ETA',
    preset: { cuisine: 'South Indian', maxEta: 35, openOnly: true },
  },
  {
    label: 'Top-rated Biryani spots (4.2+)',
    hint: 'Shows highly rated Biryani outlets in your city',
    preset: { cuisine: 'Biryani', minRating: 4.2 },
  },
  {
    label: 'Healthy bowls & salads',
    hint: 'Clean, nutrient-packed options',
    preset: { cuisine: 'Healthy' },
  },
  {
    label: 'Sweet desserts right now',
    hint: 'Gulab jamun, rasmalai & brownies',
    preset: { cuisine: 'Desserts', openOnly: true },
  },
];

export function GeniePage() {
  const { setFilters, navigate } = useApp();

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 pb-20 sm:px-6">
      <div className="overflow-hidden rounded-3xl border border-[#e9e9eb] bg-white shadow-sm">
        <div className="bg-gradient-to-r from-[#ff5200] to-[#fc8019] px-6 py-6 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold">Twiggy Genie</h1>
              <p className="text-sm text-white/90">Smart discovery &amp; safety assistant</p>
            </div>
          </div>
        </div>

        <div className="space-y-6 p-6">
          <div className="rounded-2xl border border-[#ffe4d6] bg-[#fff8f4] p-4 text-sm text-[#3d4152]">
            <p className="font-display font-bold text-[#02060c]">
              Smart Discovery Presets
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#686b78]">
              Pick a quick intent below to jump straight to filtered live results from the
              Commerce API. Conversational LangGraph ordering over the Remote MCP server plugs into
              this page in <strong className="text-[#02060c]">Days 2–3</strong>.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {QUICK_INTENTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setFilters(item.preset);
                  navigate('/');
                }}
                className="group flex flex-col justify-between rounded-2xl border border-[#e9e9eb] bg-white p-4 text-left transition-all hover:border-[#ff5200] hover:bg-[#fff8f4]"
              >
                <div>
                  <p className="font-display text-sm font-bold text-[#02060c] group-hover:text-[#ff5200]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-xs text-[#686b78]">{item.hint}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#ff5200]">
                  Apply filter
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
