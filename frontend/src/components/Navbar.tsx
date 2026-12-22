import { LogOut, Search, ShoppingBag, User as UserIcon } from 'lucide-react';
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
    { label: 'Genie', to: '/genie' },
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
    <header className="sticky top-0 z-40 border-b border-[#f0f0f2] bg-white">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: Handwritten Twiggy wordmark */}
        <button
          type="button"
          onClick={onLogoClick}
          className="text-left transition-opacity hover:opacity-85 focus:outline-none"
        >
          <span
            style={{ fontFamily: '"Caveat", cursive' }}
            className="text-4xl leading-none font-bold tracking-wide text-[#ff6501]"
          >
            Twiggy
          </span>
        </button>

        {/* Center navigation shown only after login */}
        {user && (
          <nav
            className="hidden items-center gap-1 md:flex"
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
                  className={`rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#0a0a0c] text-white'
                      : 'text-[#0a0a0c] hover:bg-[#f4f4f5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right: Login / Register when logged out; Search / Cart / Profile when logged in */}
        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleNavClick('/#restaurants')}
                aria-label="Search restaurants"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#0a0a0c] transition-colors hover:bg-[#f4f4f5]"
              >
                <Search className="h-[18px] w-[18px]" />
              </button>

              {itemCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('/cart')}
                  className="relative inline-flex h-10 items-center gap-1.5 rounded-full bg-[#fff3ec] px-3.5 text-sm font-bold text-[#ff6501] transition-colors hover:bg-[#ffe4d6]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{itemCount}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e5e7eb] bg-white px-4 text-sm font-semibold text-[#0a0a0c] transition-colors hover:bg-[#f4f4f5]"
              >
                <UserIcon className="h-4 w-4" />
                <span className="max-w-[110px] truncate">{user.name}</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                title="Logout"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="inline-flex h-10 items-center justify-center rounded-full border border-[#d4d4d8] bg-white px-5 text-sm font-semibold text-[#0a0a0c] transition-colors hover:bg-[#f4f4f5]"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="inline-flex h-10 items-center justify-center rounded-full bg-[#0a0a0c] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#222226]"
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
