import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { DashboardPage } from './pages/DashboardPage';
import { RestaurantPage } from './pages/RestaurantPage';
import { CartPage } from './pages/CartPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProfilePage } from './pages/ProfilePage';
import { GeniePage } from './pages/GeniePage';
import { PaintSplashOverlay } from './components/PaintSplashOverlay';

function AppShell() {
  const { path, splashKey, navigate, city, setCity, filters, setFilters, clearFilters, user, authLoading, cart, logout, toast } =
    useApp();

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <span
          style={{ fontFamily: '"Caveat", cursive' }}
          className="animate-pulse text-5xl font-bold tracking-wide text-[#ff6501]"
        >
          Twiggy
        </span>
      </div>
    );
  }

  const renderPage = () => {
    const restMatch = path.match(/^\/restaurant\/([^/]+)$/);
    if (restMatch) {
      return <RestaurantPage restaurantId={decodeURIComponent(restMatch[1])} />;
    }

    const orderMatch = path.match(/^\/orders\/([^/]+)$/);
    if (orderMatch) {
      return <OrdersPage focusOrderId={decodeURIComponent(orderMatch[1])} />;
    }

    switch (path) {
      case '/cart':
        return <CartPage />;
      case '/orders':
        return <OrdersPage />;
      case '/login':
        return <ProfilePage initialTab="login" />;
      case '/register':
        return <ProfilePage initialTab="register" />;
      case '/profile':
        return <ProfilePage initialTab="eval" />;
      case '/genie':
        return <GeniePage />;
      default:
        return user ? <DashboardPage /> : <HomePage />;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0a0a0c]">
      <PaintSplashOverlay triggerKey={splashKey} />

      <Navbar
        currentPath={path}
        city={city}
        onCityChange={setCity}
        searchQuery={filters.q}
        onSearchChange={(q) => setFilters({ q })}
        user={user}
        cart={cart}
        onNavigate={navigate}
        onLogoClick={() => {
          clearFilters();
          navigate('/');
        }}
        onLogout={() => {
          logout();
          navigate('/');
        }}
      />

      <div key={path} className={`animate-page-enter flex-1 overflow-x-clip ${user ? 'pb-16 md:pb-0' : ''}`}>
        {renderPage()}
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed right-3 left-3 z-[60] flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-xl sm:right-4 sm:left-auto sm:max-w-sm ${
            user ? 'bottom-20 md:bottom-5' : 'bottom-5'
          } ${
            toast.kind === 'success' ? 'bg-[#1ba672]' : 'bg-[#e43b4f]'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
