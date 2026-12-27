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

export interface UserCoords {
  lat: number;
  lng: number;
}

const CITY_COORDS: Record<(typeof CITIES)[number], UserCoords> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

function findNearestCity(lat: number, lng: number): (typeof CITIES)[number] {
  let best: (typeof CITIES)[number] = 'Bengaluru';
  let bestDist = Infinity;
  for (const c of CITIES) {
    const cc = CITY_COORDS[c];
    const dLat = (lat - cc.lat) ** 2;
    const dLng = (lng - cc.lng) ** 2;
    const d = dLat + dLng;
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

interface AppContextValue {
  path: string;
  splashKey: number;
  navigate: (to: string) => void;
  city: string;
  setCity: (city: string) => void;
  userCoords: UserCoords | null;
  locating: boolean;
  detectCurrentLocation: () => Promise<void>;
  filters: SearchFilters;
  setFilters: (next: Partial<SearchFilters>) => void;
  clearFilters: () => void;
  user: User | null;
  authLoading: boolean;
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
  const [userCoords, setUserCoords] = useState<UserCoords | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [filters, setFiltersState] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getStoredToken()));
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
      setAuthLoading(false);
      return;
    }
    try {
      const [me, userCart] = await Promise.all([api.getMe(), api.getCart()]);
      setUser(me);
      setCart(userCart);
      if (me.profile?.city && CITIES.includes(me.profile.city as (typeof CITIES)[number])) {
        setCity(me.profile.city);
      }
      if (me.profile?.lat != null && me.profile?.lng != null) {
        setUserCoords({ lat: me.profile.lat, lng: me.profile.lng });
      }
    } catch {
      api.logout();
      setUser(null);
      setCart(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const detectCurrentLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      showToast('error', 'Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
        });
      });
      const lat = Number(pos.coords.latitude.toFixed(5));
      const lng = Number(pos.coords.longitude.toFixed(5));
      const nearest = findNearestCity(lat, lng);
      setUserCoords({ lat, lng });
      setCity(nearest);

      if (user) {
        try {
          const updated = await api.updateProfile({
            ...user.profile,
            allergens: user.profile.allergens || [],
            city: nearest,
            lat,
            lng,
          });
          setUser(updated);
        } catch {
          // still keep local coordinates active
        }
      }
      showToast('success', `Location updated (${lat.toFixed(3)}, ${lng.toFixed(3)} · near ${nearest})`);
    } catch (err) {
      const msg =
        err instanceof GeolocationPositionError && err.code === err.PERMISSION_DENIED
          ? 'Location permission denied. Please allow location access in your browser.'
          : 'Could not detect your current location. Select a city manually.';
      showToast('error', msg);
    } finally {
      setLocating(false);
    }
  }, [user, showToast]);

  const logout = useCallback(() => {
    api.logout();
    setUser(null);
    setCart(null);
    setUserCoords(null);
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
        userCoords,
        locating,
        detectCurrentLocation,
        filters,
        setFilters,
        clearFilters,
        user,
        authLoading,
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
