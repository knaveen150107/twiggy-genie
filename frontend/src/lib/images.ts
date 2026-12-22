const CUISINE_IMAGE_MAP: Record<string, string> = {
  'South Indian': '/images/south-indian.jpg',
  'Biryani': '/images/biryani.jpg',
  'North Indian': '/images/north-indian.jpg',
  'Chinese': '/images/chinese.jpg',
  'Street Food': '/images/street-food.jpg',
  'Healthy': '/images/healthy.jpg',
  'Desserts': '/images/desserts.jpg',
  'Seafood': '/images/seafood.jpg',
};

export const HERO_IMAGE = '/images/hero-banner.jpg';

export function getCuisineImage(cuisine: string): string {
  return CUISINE_IMAGE_MAP[cuisine] ?? HERO_IMAGE;
}

export function getPriceBandLabel(band: number): string {
  switch (band) {
    case 1:
      return '₹200 for two';
    case 2:
      return '₹400 for two';
    case 3:
      return '₹700 for two';
    default:
      return '₹1,000+ for two';
  }
}

export function getPromoBadge(restaurantId: string, priceBand: number, isOpen: boolean): string {
  if (!isOpen) return 'CURRENTLY CLOSED';
  const num = parseInt(restaurantId.replace(/\D/g, ''), 10) || 1;
  if (priceBand === 1) return `ITEMS AT ₹${89 + (num % 5) * 10}`;
  const offers = [
    '50% OFF UPTO ₹100',
    'FLAT ₹125 OFF',
    '20% OFF ABOVE ₹299',
    'FREE DELIVERY',
    '40% OFF UPTO ₹80',
  ];
  return offers[num % offers.length];
}
