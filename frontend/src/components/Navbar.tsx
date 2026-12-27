import { Home, LogOut, MessageSquare, Package, ShoppingBag, Store, User as UserIcon } from 'lucide-react';
import { type Cart, type User } from '../types';

interface NavbarProps {
  currentPath: string;
  city: string;
  onCityChange: (city: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  user: User | null;
  cart: Cart | null;
  onNavigate: (to: string) => void;
  onLogoClick: () => void;
  onLogout: () => void;
}

export function Navbar({
  currentPath,
  onNavigate,
  onLogoClick,
  onLogout,
  user,
  cart,
}: NavbarProps) {
  const itemCount = cart?.item_count ?? 0;

  const navItems = [
    { label: 'Home', to: '/' },
    { label: 'Restaurants', to: '/#restaurants' },
    { label: 'Discover', to: '/genie' },
    { label: 'Orders', to: '/orders' },
  ];

  const handleNavClick = (to: string) => {
    if (to === '/#restaurants') {
      if (currentPath !== '/') {
        onNavigate('/');
        window.setTimeout(() => {
          document.getElementById('restaurants-section')?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      } else {
        document.getElementById('restaurants-section')?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    onNavigate(to);
  };

  return (
    <>
      <header className="sticky top-0 z-40 px-2.5 pt-2.5 pb-1 sm:px-6 sm:pt-3">
        {/* Floating glassmorphic pill-island navigation bar */}
        <div className="mx-auto flex h-[54px] max-w-6xl items-center justify-between gap-2 rounded-full border border-[#e7e7ea]/90 bg-white/85 px-3 shadow-[0_8px_30px_-12px_rgba(10,10,12,0.12)] backdrop-blur-xl sm:h-[60px] sm:gap-3 sm:px-5">
          {/* Left: Handwritten Twiggy wordmark */}
          <button
            type="button"
            onClick={onLogoClick}
            className="flex shrink-0 items-center pl-1 text-left transition-opacity hover:opacity-80 focus:outline-none"
          >
            <span
              style={{ fontFamily: '"Caveat", cursive' }}
              className="text-[28px] leading-none font-bold tracking-wide text-[#ff6501] sm:text-[32px]"
            >
              Twiggy
            </span>
          </button>

          {/* Center: Floating pill track (logged-in desktop) */}
          {user && (
            <nav
              className="hidden items-center gap-0.5 rounded-full bg-[#f4f4f5]/90 p-1 md:flex"
              aria-label="Primary navigation"
            >
              {navItems.map((item) => {
                const isActive =
                  item.to === '/'
                    ? currentPath === '/'
                    : item.to !== '/#restaurants' && currentPath.startsWith(item.to);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleNavClick(item.to)}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold tracking-tight transition-all duration-200 ${
                      isActive
                        ? 'bg-[#0a0a0c] text-white'
                        : 'text-[#52525b] hover:text-[#0a0a0c]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: Actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {user ? (
              <>
                {itemCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/cart')}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[#ff6501] px-2.5 text-xs font-bold text-white transition-colors hover:bg-[#e65a00] sm:h-9 sm:gap-1.5 sm:px-3"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>{itemCount}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('/profile')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-2.5 text-xs font-bold text-[#0a0a0c] transition-colors hover:border-[#0a0a0c] sm:h-9 sm:px-3.5"
                >
                  <UserIcon className="h-3.5 w-3.5" />
                  <span className="max-w-[68px] truncate sm:max-w-[90px]">{user.name.split(' ')[0]}</span>
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  aria-label="Logout"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#0a0a0c] text-xs font-bold text-white transition-colors hover:bg-red-600 sm:h-9 sm:w-auto sm:gap-1.5 sm:px-3.5"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="inline-flex h-8 items-center justify-center rounded-full px-3.5 text-xs font-bold text-[#0a0a0c] transition-colors hover:bg-[#f4f4f5] sm:h-9 sm:px-4"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="inline-flex h-8 items-center justify-center rounded-full bg-[#0a0a0c] px-4 text-xs font-bold text-white transition-colors hover:bg-[#ff6501] sm:h-9 sm:px-5"
                >
                  Register
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom tab navigation (logged-in only) */}
      {user && (
        <nav
          aria-label="Mobile navigation"
          className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#e7e7ea] bg-white/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
            {[
              { label: 'Home', to: '/', Icon: Home, active: currentPath === '/' },
              { label: 'Kitchens', to: '/#restaurants', Icon: Store, active: false },
              { label: 'Genie', to: '/genie', Icon: MessageSquare, active: currentPath.startsWith('/genie') },
              { label: 'Orders', to: '/orders', Icon: Package, active: currentPath.startsWith('/orders') },
              { label: 'Cart', to: '/cart', Icon: ShoppingBag, active: currentPath.startsWith('/cart'), badge: itemCount },
            ].map(({ label, to, Icon, active, badge }) => (
              <button
                key={label}
                type="button"
                onClick={() => handleNavClick(to)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition-colors ${
                  active ? 'text-[#ff6501]' : 'text-[#52525b] hover:text-[#0a0a0c]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {badge && badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff6501] px-1 text-[9px] font-extrabold text-white">
                      {badge}
                    </span>
                  ) : null}
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
