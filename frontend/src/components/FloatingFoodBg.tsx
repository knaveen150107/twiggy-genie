import {
  Beef,
  CakeSlice,
  Carrot,
  ChefHat,
  Coffee,
  Cookie,
  Croissant,
  Flame,
  IceCreamCone,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  Utensils,
} from 'lucide-react';

const ITEMS = [
  { Icon: Pizza, top: '7%', left: '4%', size: 64, cls: 'food-float-a', delay: '0s' },
  { Icon: Coffee, top: '14%', left: '24%', size: 54, cls: 'food-float-b', delay: '-2s' },
  { Icon: ChefHat, top: '6%', left: '46%', size: 62, cls: 'food-float-a', delay: '-4s' },
  { Icon: Soup, top: '15%', left: '68%', size: 60, cls: 'food-float-b', delay: '-1s' },
  { Icon: Cookie, top: '9%', left: '89%', size: 56, cls: 'food-float-a', delay: '-3s' },
  { Icon: Croissant, top: '36%', left: '2%', size: 60, cls: 'food-float-b', delay: '-5s' },
  { Icon: Salad, top: '42%', left: '41%', size: 54, cls: 'food-float-a', delay: '-2.5s' },
  { Icon: IceCreamCone, top: '37%', left: '92%', size: 64, cls: 'food-float-b', delay: '-1.5s' },
  { Icon: Utensils, top: '64%', left: '6%', size: 58, cls: 'food-float-a', delay: '-3.5s' },
  { Icon: Flame, top: '76%', left: '27%', size: 52, cls: 'food-float-b', delay: '-0.8s' },
  { Icon: CakeSlice, top: '80%', left: '49%', size: 62, cls: 'food-float-a', delay: '-4.2s' },
  { Icon: Sandwich, top: '72%', left: '72%', size: 64, cls: 'food-float-b', delay: '-2.8s' },
  { Icon: Beef, top: '82%', left: '87%', size: 58, cls: 'food-float-a', delay: '-1.2s' },
  { Icon: Carrot, top: '54%', left: '53%', size: 50, cls: 'food-float-b', delay: '-3.1s' },
];

export function FloatingFoodBg() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {ITEMS.map(({ Icon, top, left, size, cls, delay }, idx) => (
        <span
          key={idx}
          style={{ top, left, animationDelay: delay }}
          className={`absolute text-white/[0.25] ${cls}`}
        >
          <Icon style={{ width: size, height: size }} strokeWidth={1.65} />
        </span>
      ))}
    </div>
  );
}
