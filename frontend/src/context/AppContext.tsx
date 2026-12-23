import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError, getStoredToken } from '../lib/api';
import { CITIES, type Cart, type Dish, type User } from '../types';

export interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export interface SearchFilters {
  q: string;
  cuisine: string;
  openOnly: boolean;
  minRating?: number;
  maxEta?: number;
  maxPriceBand?: number;
}

interface AppContextValue {
  path: string;
  splashKey: number;
  navigate: (to: string) => void;
  city: string;
  setCity: (city: string) => void;
  filters: SearchFilters;
  setFilters: (next: Partial<SearchFilters>) => void;
  clearFilters: () => void;
  user: User | null;
  cart: Cart | null;
  loadSession: () => Promise<void>;
  logout: () => void;
  addToCart: (dish: Dish) => Promise<void>;
  updateCartQty: (dishId: string, qty: number) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCart: () => Promise<void>;
  toast: Toast | null;
  showToast: (kind: 'success' | 'error', text: string) => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  q: '',
  cuisine: '',
  openOnly: false,
  minRating: undefined,
  maxEta: undefined,
  maxPriceBand: undefined,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [splashKey, setSplashKey] = useState<number>(0);
  const [city, setCity] = useState<string>('Bengaluru');
  const [filters, setFiltersState] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [user, setUser] = useState<User | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4000);
  }, []);

  const navigate = useCallback((to: string) => {
    const currentPath = window.location.pathname || '/';
    if (currentPath === to) return;

    const isAuthRoute = (p: string) => p === '/login' || p === '/register';
    const shouldSplash =
      (currentPath === '/' && isAuthRoute(to)) ||
      (isAuthRoute(currentPath) && to === '/');
    if (shouldSplash) {
      setSplashKey((k) => k + 1);
      window.setTimeout(() => {
        window.history.pushState({}, '', to);
        setPath(to);
        window.scrollTo({ top: 0 });
      }, 390);
      return;
    }

    window.history.pushState({}, '', to);
    setPath(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setFilters = useCallback((next: Partial<SearchFilters>) => {
    setFiltersState((prev) => ({ ...prev, ...next }));
  }, []);

  const clearFilters = useCallback(() => {
    setFiltersState(DEFAULT_FILTERS);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!getStoredToken()) {
      setCart(null);
      return;
    }
    try {
      const c = await api.getCart();
      setCart(c);
    } catch {
      // keep existing state on transient error
    }
  }, []);

  const loadSession = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setCart(null);
      return;
    }
    try {
      const [me, userCart] = await Promise.all([api.getMe(), api.getCart()]);
      setUser(me);
      setCart(userCart);
      if (me.profile?.city && CITIES.includes(me.profile.city as (typeof CITIES)[number])) {
        setCity(me.profile.city);
      }
    } catch {
      api.logout();
      setUser(null);
      setCart(null);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const logout = useCallback(() => {
    api.logout();
    setUser(null);
    setCart(null);
    showToast('success', 'Signed out');
  }, [showToast]);

  const addToCart = useCallback(
    async (dish: Dish) => {
      if (!user) {
        showToast('error', 'Sign in or create a quick eval profile to add items.');
        navigate('/profile');
        return;
      }
      try {
        const updated = await api.addToCart(dish.id, 1);
        setCart(updated);
        showToast('success', `Added ${dish.name} to cart`);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.errors.length
              ? err.errors.join(' ')
              : err.message
            : 'Failed to add item';
        showToast('error', msg);
      }
    },
    [user, navigate, showToast],
  );

  const updateCartQty = useCallback(
    async (dishId: string, qty: number) => {
      try {
        const updated = await api.updateCartItem(dishId, qty);
        setCart(updated);
      } catch (err) {
        showToast('error', err instanceof ApiError ? err.message : 'Failed to update cart');
      }
    },
    [showToast],
  );

  const clearCart = useCallback(async () => {
    try {
      const updated = await api.clearCart();
      setCart(updated);
      showToast('success', 'Cart cleared');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to clear cart');
    }
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        path,
        splashKey,
        navigate,
        city,
        setCity,
        filters,
        setFilters,
        clearFilters,
        user,
        cart,
        loadSession,
        logout,
        addToCart,
        updateCartQty,
        clearCart,
        refreshCart,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
