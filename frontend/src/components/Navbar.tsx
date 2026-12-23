import { LogOut, ShoppingBag, User as UserIcon } from 'lucide-react';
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
    <header className="sticky top-0 z-40 px-3 pt-3 pb-1 sm:px-6">
      {/* Innovative floating glassmorphic pill-island navigation bar */}
      <div className="mx-auto flex h-[60px] max-w-6xl items-center justify-between gap-3 rounded-full border border-[#e7e7ea]/90 bg-white/85 px-4 shadow-[0_8px_30px_-12px_rgba(10,10,12,0.12)] backdrop-blur-xl sm:px-5">
        {/* Left: Handwritten Twiggy wordmark */}
        <button
          type="button"
          onClick={onLogoClick}
          className="flex shrink-0 items-center pl-1 text-left transition-opacity hover:opacity-80 focus:outline-none"
        >
          <span
            style={{ fontFamily: '"Caveat", cursive' }}
            className="text-[32px] leading-none font-bold tracking-wide text-[#ff6501]"
          >
            Twiggy
          </span>
        </button>

        {/* Center: Floating pill track (logged-in only) */}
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
        <div className="flex items-center gap-2">
          {user ? (
            <>
              {itemCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('/cart')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#ff6501] px-3 text-xs font-bold text-white transition-colors hover:bg-[#e65a00]"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{itemCount}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3.5 text-xs font-bold text-[#0a0a0c] transition-colors hover:border-[#0a0a0c]"
              >
                <UserIcon className="h-3.5 w-3.5" />
                <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                title="Logout"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0a0a0c] px-3.5 text-xs font-bold text-white transition-colors hover:bg-red-600"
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
                className="inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-bold text-[#0a0a0c] transition-colors hover:bg-[#f4f4f5]"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0a0a0c] px-5 text-xs font-bold text-white transition-colors hover:bg-[#ff6501]"
              >
                Register
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
