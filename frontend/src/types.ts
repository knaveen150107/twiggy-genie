export type DietType = 'veg' | 'jain' | 'egg' | 'nonveg';

export interface UserProfile {
  diet?: DietType | null;
  allergens: string[];
  city?: string | null;
  budget?: number | null;
  spice_preference?: number | null;
  lat?: number | null;
  lng?: number | null;
}

export interface User {
  id: string;
  email: string;
  phone?: string | null;
  name: string;
  is_eval: boolean;
  profile: UserProfile;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  token_type: string;
  user: User;
}

export interface EtaBreakdown {
  prep_minutes: number;
  travel_minutes: number;
  handoff_minutes: number;
  total_eta_minutes: number;
  distance_km: number;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km?: number | null;
  eta_minutes?: number | null;
}

export interface RestaurantListResponse {
  count: number;
  items: Restaurant[];
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes?: number | null;
}

export interface MenuResponse {
  restaurant: Restaurant;
  dish_count: number;
  dishes: Dish[];
}

export interface CartItem {
  dish_id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  prep_minutes: number;
  quantity: number;
  line_total: number;
}

export interface Cart {
  user_id: string;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  eta?: EtaBreakdown | null;
  requires_high_value_approval: boolean;
  updated_at?: string | null;
}

export interface OrderItem {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderPreview {
  confirmation_id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta?: EtaBreakdown | null;
  requires_high_value_approval: boolean;
  expires_at: string;
}

export interface OrderStatusEvent {
  status: string;
  timestamp: string;
}

export interface Order {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
  eta_minutes: number;
  high_value_approved: boolean;
  status_history: OrderStatusEvent[];
  created_at: string;
  updated_at: string;
}

export const CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
] as const;

export const CUISINES = [
  'South Indian',
  'Biryani',
  'North Indian',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
] as const;

export const ALLERGEN_OPTIONS = [
  'peanut',
  'dairy',
  'gluten',
  'soy',
  'egg',
  'tree_nut',
  'shellfish',
] as const;
