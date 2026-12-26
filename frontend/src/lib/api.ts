import type {
  AuthResponse,
  Cart,
  MenuResponse,
  Order,
  OrderPreview,
  Restaurant,
  RestaurantListResponse,
  User,
  UserProfile,
} from '../types';

const TOKEN_STORAGE_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  errors: string[];

  constructor(message: string, status: number, errors: string[] = []) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let errors: string[] = [];
    try {
      const data = await res.json();
      if (typeof data.detail === 'string') {
        msg = data.detail;
      } else if (data.detail && typeof data.detail === 'object') {
        msg = data.detail.message || msg;
        if (Array.isArray(data.detail.errors)) {
          errors = data.detail.errors;
        }
      }
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(msg, res.status, errors);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  async register(
    email: string,
    password: string,
    name: string,
    profile: UserProfile,
    phone?: string,
  ): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        name,
        phone: phone?.trim() || undefined,
        profile,
      }),
    });
    setStoredToken(res.token);
    return res;
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token);
    return res;
  },

  async requestOtp(email: string): Promise<{
    message: string;
    email: string;
    expires_in_seconds: number;
    dev_otp?: string | null;
  }> {
    return request('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async verifyOtp(email: string, otp: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
    setStoredToken(res.token);
    return res;
  },

  async resetPasswordWithOtp(
    email: string,
    otp: string,
    new_password: string,
  ): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/otp/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, otp, new_password }),
    });
    setStoredToken(res.token);
    return res;
  },

  async createEvalToken(profile: {
    diet?: string | null;
    allergens: string[];
    city: string;
    budget?: number | null;
  }): Promise<{ token: string }> {
    const res = await request<{ token: string }>('/api/eval/token', {
      method: 'POST',
      body: JSON.stringify(profile),
    });
    setStoredToken(res.token);
    return res;
  },

  async getMe(): Promise<User> {
    return request<User>('/api/auth/me');
  },

  async updateProfile(profile: UserProfile): Promise<User> {
    return request<User>('/api/auth/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
  },

  logout(): void {
    setStoredToken(null);
  },

  // Catalog
  async getRestaurants(params: {
    city?: string;
    cuisine?: string;
    q?: string;
    min_rating?: number;
    max_price_band?: number;
    is_open?: boolean;
    max_eta_minutes?: number;
    lat?: number;
    lng?: number;
    limit?: number;
  }): Promise<RestaurantListResponse> {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        sp.set(k, String(v));
      }
    });
    const qs = sp.toString();
    return request<RestaurantListResponse>(`/api/restaurants${qs ? `?${qs}` : ''}`);
  },

  async getRestaurant(id: string): Promise<Restaurant> {
    return request<Restaurant>(`/api/restaurants/${encodeURIComponent(id)}`);
  },

  async getMenu(
    restaurantId: string,
    params: {
      diet?: string;
      exclude_allergens?: string[];
      max_price?: number;
      min_spice?: number;
      max_spice?: number;
      max_eta_minutes?: number;
    } = {},
  ): Promise<MenuResponse> {
    const sp = new URLSearchParams();
    if (params.diet) sp.set('diet', params.diet);
    if (params.max_price !== undefined) sp.set('max_price', String(params.max_price));
    if (params.min_spice !== undefined) sp.set('min_spice', String(params.min_spice));
    if (params.max_spice !== undefined) sp.set('max_spice', String(params.max_spice));
    if (params.max_eta_minutes !== undefined) sp.set('max_eta_minutes', String(params.max_eta_minutes));
    if (params.exclude_allergens) {
      params.exclude_allergens.forEach((a) => sp.append('exclude_allergens', a));
    }
    const qs = sp.toString();
    return request<MenuResponse>(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu${qs ? `?${qs}` : ''}`);
  },

  // Cart
  async getCart(): Promise<Cart> {
    return request<Cart>('/api/cart');
  },

  async addToCart(dish_id: string, quantity = 1): Promise<Cart> {
    return request<Cart>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id, quantity }),
    });
  },

  async updateCartItem(dish_id: string, quantity: number): Promise<Cart> {
    return request<Cart>(`/api/cart/items/${encodeURIComponent(dish_id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
  },

  async removeCartItem(dish_id: string): Promise<Cart> {
    return request<Cart>(`/api/cart/items/${encodeURIComponent(dish_id)}`, {
      method: 'DELETE',
    });
  },

  async clearCart(): Promise<Cart> {
    return request<Cart>('/api/cart', {
      method: 'DELETE',
    });
  },

  // Orders & Simulator
  async previewOrder(): Promise<OrderPreview> {
    return request<OrderPreview>('/api/orders/preview', {
      method: 'POST',
    });
  },

  async placeOrder(confirmation_id: string, high_value_approved = false): Promise<Order> {
    return request<Order>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id, high_value_approved }),
    });
  },

  async listOrders(): Promise<Order[]> {
    return request<Order[]>('/api/orders');
  },

  async getOrder(orderId: string): Promise<Order> {
    return request<Order>(`/api/orders/${encodeURIComponent(orderId)}`);
  },

  async advanceOrder(orderId: string, target_status?: string): Promise<Order> {
    return request<Order>(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
      method: 'POST',
      body: JSON.stringify(target_status ? { target_status } : {}),
    });
  },

  async cancelOrder(orderId: string): Promise<Order> {
    return request<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    });
  },

  // Genie Agent (uses the 8 MCP tools)
  async chatWithGenie(
    message: string,
    constraints?: Record<string, unknown>,
  ): Promise<{
    reply: string;
    tool_trace: Array<{
      tool: string;
      arguments: Record<string, unknown>;
      status: string;
      summary: string;
    }>;
    pending_preview: OrderPreview | null;
    clarifying_question: boolean;
    refused_for_safety: boolean;
    constraints: Record<string, unknown>;
  }> {
    return request('/api/agent/chat', {
      method: 'POST',
      body: JSON.stringify({ message, constraints }),
    });
  },
};
