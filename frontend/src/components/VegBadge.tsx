interface VegBadgeProps {
  type: 'veg' | 'egg' | 'nonveg';
}

export function VegBadge({ type }: VegBadgeProps) {
  const color =
    type === 'veg' ? 'border-[#1ba672] text-[#1ba672]' : type === 'egg' ? 'border-[#d97706] text-[#d97706]' : 'border-[#e43b4f] text-[#e43b4f]';
  const dot =
    type === 'veg' ? 'bg-[#1ba672]' : type === 'egg' ? 'bg-[#d97706]' : 'bg-[#e43b4f]';
  const label = type === 'veg' ? 'Vegetarian' : type === 'egg' ? 'Contains egg' : 'Non-vegetarian';

  return (
    <span
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] ${color}`}
      title={label}
      aria-label={label}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
    </span>
  );
}
