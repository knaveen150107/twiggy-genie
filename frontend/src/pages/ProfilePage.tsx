import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  LocateFixed,
  Lock,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
  UtensilsCrossed,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import { ALLERGEN_OPTIONS, CITIES, type DietType } from '../types';
import { TwiggyLogo } from '../components/TwiggyLogo';
import { OtpInput, type OtpStatus } from '../components/OtpInput';

type Tab = 'login' | 'register' | 'eval';

interface ProfilePageProps {
  initialTab?: Tab;
}

export function ProfilePage({ initialTab = 'login' }: ProfilePageProps) {
  const {
    user,
    city: globalCity,
    userCoords,
    locating,
    detectCurrentLocation,
    loadSession,
    logout,
    navigate,
    showToast,
  } = useApp();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  // Forgot password OTP reset state
  const [forgotMode, setForgotMode] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otpStatus, setOtpStatus] = useState<OtpStatus>('idle');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [diet, setDiet] = useState<DietType>('veg');
  const [city, setCity] = useState<string>(globalCity);
  const [budget, setBudget] = useState<string>('500');
  const [allergens, setAllergens] = useState<string[]>(['peanut']);
  const [savingProfile, setSavingProfile] = useState(false);

  // Sync editable preferences when user profile loads
  useEffect(() => {
    if (!user) return;
    setDiet((user.profile?.diet as DietType) || 'veg');
    setCity(user.profile?.city || globalCity);
    setBudget(user.profile?.budget != null ? String(user.profile.budget) : '');
    setAllergens(user.profile?.allergens || []);
  }, [user, globalCity]);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setForgotMode(false);
    setOtpSent(false);
    setOtpCode('');
    setNewPassword('');
    setOtpStatus('idle');
    setDevOtpHint(null);
  }, [initialTab]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSendOtp = async () => {
    if (!email.trim()) {
      setError('Please enter your email address first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.requestOtp(email.trim());
      setOtpSent(true);
      setOtpCode('');
      setOtpStatus('idle');
      setDevOtpHint(res.dev_otp ?? null);
      setResendCooldown(30);
      showToast('success', '6-digit OTP sent to your email!');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (tab === 'eval') {
        await api.createEvalToken({
          diet,
          allergens,
          city,
          budget: budget ? Number(budget) : null,
        });
      } else if (tab === 'login') {
        if (!forgotMode) {
          await api.login(email, password);
        } else if (!otpSent) {
          await handleSendOtp();
          return;
        } else {
          if (otpCode.trim().length !== 6) {
            setOtpStatus('error');
            setError('Please enter all 6 digits of the OTP.');
            return;
          }
          try {
            await api.resetPasswordWithOtp(email.trim(), otpCode.trim(), newPassword);
            setOtpStatus('success');
            await new Promise((r) => window.setTimeout(r, 650));
          } catch (otpErr) {
            setOtpStatus('error');
            throw otpErr;
          }
        }
      } else {
        await api.register(
          email,
          password,
          name,
          {
            allergens: [],
            city: globalCity,
          },
          phone,
        );
      }
      await loadSession();
      showToast('success', 'Signed in successfully');
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePreferences = async () => {
    setSavingProfile(true);
    try {
      await api.updateProfile({
        diet,
        city,
        budget: budget ? Number(budget) : null,
        allergens,
      });
      await loadSession();
      showToast('success', 'Preferences saved');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to save preferences');
    } finally {
      setSavingProfile(false);
    }
  };

  // Logged-in account overview
  if (user) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12 pb-20 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-[#e5e7eb] bg-white shadow-sm">
          <div className="border-b border-[#f0f0f2] bg-gradient-to-r from-[#ff7a18] to-[#ff6501] px-6 py-5 text-white">
            <h1 className="font-display text-2xl font-extrabold">Account &amp; Safety Profile</h1>
            <p className="mt-1 text-xs text-white/90">
              Your dietary &amp; allergen rules are enforced on the backend.
            </p>
          </div>
          <div className="space-y-4 p-6">
            <div className="rounded-2xl border border-[#e5e7eb] bg-[#fafafa] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-lg font-bold text-[#0a0a0c]">{user.name}</p>
                  <p className="text-xs text-[#52525b]">{user.email}</p>
                  {user.phone && (
                    <p className="mt-0.5 text-xs font-medium text-[#52525b]">{user.phone}</p>
                  )}
                </div>
                {user.is_eval && (
                  <span className="rounded-full bg-[#fff3ec] px-2.5 py-1 text-[10px] font-bold text-[#ff6501] uppercase">
                    Eval User
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-3 border-t border-[#e5e7eb] pt-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0a0a0c]">
                  <ShieldCheck className="h-4 w-4 text-[#1ba672]" />
                  Dietary &amp; Allergen Preferences
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-xs">
                    <span className="mb-1 block font-semibold text-[#52525b]">Diet</span>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as DietType)}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold focus:border-[#ff6501] focus:outline-none"
                    >
                      <option value="veg">Veg</option>
                      <option value="jain">Jain</option>
                      <option value="egg">Egg</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block font-semibold text-[#52525b]">City</span>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold focus:border-[#ff6501] focus:outline-none"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-[#52525b]">Budget (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="No limit"
                    className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold focus:border-[#ff6501] focus:outline-none"
                  />
                </label>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#52525b]">
                    Exclude Allergens
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-[#ff6501] bg-[#fff3ec] text-[#ff6501]'
                              : 'border-[#d4d4d8] bg-white text-[#52525b] hover:border-[#0a0a0c]'
                          }`}
                        >
                          {a.replace('_', ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={locating}
                  onClick={detectCurrentLocation}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold text-[#0a0a0c] transition-colors hover:border-[#ff6501] hover:text-[#ff6501] disabled:opacity-60"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="h-3.5 w-3.5 text-[#ff6501]" />
                  )}
                  {userCoords
                    ? `GPS Saved (${userCoords.lat.toFixed(3)}, ${userCoords.lng.toFixed(3)}) — Update`
                    : 'Use Current Location (GPS)'}
                </button>

                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={handleSavePreferences}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#ff6501] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#e65a00] disabled:opacity-60"
                >
                  {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Preferences
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="w-full rounded-full bg-[#0a0a0c] px-4 py-3 text-sm font-semibold text-white hover:bg-[#222226]"
            >
              View My Orders
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="grid min-h-[calc(100dvh-76px)] grid-cols-1 bg-white lg:grid-cols-2">
      {/* LEFT PANEL: Innovative Orange Brand Side (50%) with Wavy Organic Right Edge */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#ff7a18] via-[#ff6501] to-[#dc4600] px-5 py-6 text-white sm:px-8 sm:py-8 lg:px-16 lg:py-12">
        {/* Decorative subtle translucent background circles */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -right-12 -bottom-24 h-80 w-80 rounded-full bg-black/15 blur-3xl" />

        {/* Back + angled stylized Twiggy branding matching sketch */}
        <div className="relative z-10">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>

          <div className="mt-4 flex items-center gap-3 lg:mt-8 lg:gap-3.5">
            <TwiggyLogo size="lg" />
            <span
              style={{ fontFamily: '"Caveat", cursive' }}
              className="-rotate-6 text-5xl font-bold tracking-wide text-white sm:text-6xl lg:text-7xl"
            >
              Twiggy
            </span>
          </div>

          <h2 className="mt-4 max-w-sm font-display text-xl font-extrabold leading-tight sm:text-2xl lg:mt-8 lg:text-3xl">
            Fresh meals, tailored safely to your taste.
          </h2>
          <p className="mt-2 hidden max-w-sm text-sm leading-relaxed text-white/90 sm:block lg:mt-3">
            Explore 120+ kitchens and 3,000 dishes across 6 cities with real-time delivery ETAs and
            built-in dietary protection.
          </p>
        </div>

        {/* Visual dish preview cluster + stats (desktop/tablet) */}
        <div className="relative z-10 mt-10 hidden lg:block">
          <div className="mb-6 flex items-center -space-x-4">
            <img
              src="/images/biryani.jpg"
              alt="Biryani"
              className="h-16 w-16 rounded-full border-2 border-white object-cover shadow-lg"
            />
            <img
              src="/images/south-indian.jpg"
              alt="Masala Dosa"
              className="h-16 w-16 rounded-full border-2 border-white object-cover shadow-lg"
            />
            <img
              src="/images/north-indian.jpg"
              alt="Paneer Butter Masala"
              className="h-16 w-16 rounded-full border-2 border-white object-cover shadow-lg"
            />
            <img
              src="/images/desserts.jpg"
              alt="Indian Desserts"
              className="h-16 w-16 rounded-full border-2 border-white object-cover shadow-lg"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-white/25 pt-5 text-xs">
            <div>
              <p className="font-display text-xl font-extrabold">120+</p>
              <p className="text-white/85 flex items-center gap-1 mt-0.5">
                <UtensilsCrossed className="h-3 w-3" /> Kitchens
              </p>
            </div>
            <div>
              <p className="font-display text-xl font-extrabold">3,000</p>
              <p className="text-white/85 mt-0.5">Curated dishes</p>
            </div>
            <div>
              <p className="font-display text-xl font-extrabold">~25m</p>
              <p className="text-white/85 flex items-center gap-1 mt-0.5">
                <Clock className="h-3 w-3" /> Avg ETA
              </p>
            </div>
          </div>
        </div>

        {/* Organic vertical SVG wave carving smoothly into the white right panel */}
        <svg
          viewBox="0 0 120 900"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-[-1px] hidden h-full w-16 text-white lg:block xl:w-20"
        >
          <path
            d="M42,0 C98,85 8,165 68,260 C118,340 12,430 62,520 C112,610 18,700 66,790 C92,840 72,880 58,900 L120,900 L120,0 Z"
            fill="currentColor"
          />
        </svg>
      </aside>

      {/* RIGHT PANEL: Crisp White Auth Form (50%) */}
      <main className="flex items-start justify-center px-4 py-7 sm:px-10 sm:py-10 lg:items-center lg:px-12">
        <div className="w-full max-w-md">
          <div className="mb-5 sm:mb-6">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0a0a0c] sm:text-3xl">
              {tab === 'login'
                ? forgotMode
                  ? 'Reset your password'
                  : 'Welcome back'
                : tab === 'register'
                  ? 'Create your account'
                  : 'Quick eval session'}
            </h1>
            <p className="mt-1.5 text-sm text-[#52525b]">
              {tab === 'login'
                ? forgotMode
                  ? 'Enter your registered email to receive a 6-digit OTP and set a new password.'
                  : 'Sign in with your email and password to manage your cart and orders.'
                : tab === 'register'
                  ? 'Set up your account in seconds.'
                  : 'Instantly spin up a fresh profile with diet & allergen rules.'}
            </p>
          </div>

          {/* Sleek pill tab switcher */}
          <div className="mb-6 grid grid-cols-3 gap-1 rounded-full bg-[#f4f4f5] p-1">
            {(
              [
                ['login', 'Login'],
                ['register', 'Register'],
                ['eval', 'Quick Eval'],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setError(null);
                  navigate(id === 'register' ? '/register' : id === 'login' ? '/login' : '/profile');
                }}
                className={`rounded-full py-2 text-xs font-bold transition-all ${
                  tab === id
                    ? 'bg-[#0a0a0c] text-white shadow-sm'
                    : 'text-[#52525b] hover:text-[#0a0a0c]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form key={tab} onSubmit={handleSubmit} className="animate-auth-slide space-y-4">
            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {tab === 'register' && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#27272a]">Full name</span>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Naveen Kumar"
                      className="w-full rounded-2xl border border-[#e5e7eb] bg-[#fafafa] py-3 pr-4 pl-11 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#ff6501] focus:bg-white focus:ring-2 focus:ring-[#ff6501]/15 focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#27272a]">
                    Phone number <span className="font-normal text-[#71717a]">(optional)</span>
                  </span>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-2xl border border-[#e5e7eb] bg-[#fafafa] py-3 pr-4 pl-11 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#ff6501] focus:bg-white focus:ring-2 focus:ring-[#ff6501]/15 focus:outline-none"
                    />
                  </div>
                </label>
              </>
            )}

            {(tab === 'login' || tab === 'register') && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#27272a]">
                    Email address
                  </span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
                    <input
                      type="email"
                      required
                      disabled={tab === 'login' && forgotMode && otpSent}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-2xl border border-[#e5e7eb] bg-[#fafafa] py-3 pr-4 pl-11 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#ff6501] focus:bg-white focus:ring-2 focus:ring-[#ff6501]/15 focus:outline-none disabled:opacity-65"
                    />
                  </div>
                </label>

                {tab === 'login' && !forgotMode && (
                  <label className="block">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#27272a]">Password</span>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setOtpSent(false);
                          setOtpCode('');
                          setNewPassword('');
                          setOtpStatus('idle');
                          setError(null);
                        }}
                        className="text-xs font-semibold text-[#ff6501] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-2xl border border-[#e5e7eb] bg-[#fafafa] py-3 pr-11 pl-11 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#ff6501] focus:bg-white focus:ring-2 focus:ring-[#ff6501]/15 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-[#71717a] hover:bg-[#e5e7eb]/60 hover:text-[#0a0a0c]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </label>
                )}

                {tab === 'login' && forgotMode && otpSent && (
                  <div className="space-y-3">
                    {devOtpHint && (
                      <div className="rounded-xl border border-[#ff6501]/30 bg-[#fff8f3] px-3.5 py-2 text-xs text-[#27272a]">
                        Dev mode OTP: <strong className="font-mono text-[#ff6501] tracking-widest">{devOtpHint}</strong>
                      </div>
                    )}
                    <div className="space-y-2">
                      <span className="block text-center text-xs font-semibold text-[#27272a]">
                        Enter 6-digit OTP
                      </span>
                      <OtpInput
                        value={otpCode}
                        status={otpStatus}
                        disabled={loading || otpStatus === 'success'}
                        onChange={(val) => {
                          setOtpCode(val);
                          if (otpStatus !== 'idle') setOtpStatus('idle');
                          if (error) setError(null);
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                          setOtpStatus('idle');
                          setDevOtpHint(null);
                        }}
                        className="font-semibold text-[#52525b] hover:text-[#0a0a0c]"
                      >
                        Change email
                      </button>
                      <button
                        type="button"
                        disabled={resendCooldown > 0 || loading}
                        onClick={handleSendOtp}
                        className="font-semibold text-[#ff6501] hover:underline disabled:text-[#9ca3af] disabled:no-underline"
                      >
                        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                      </button>
                    </div>

                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-[#27272a]">
                        New password
                      </span>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full rounded-2xl border border-[#e5e7eb] bg-[#fafafa] py-3 pr-11 pl-11 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#ff6501] focus:bg-white focus:ring-2 focus:ring-[#ff6501]/15 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-[#71717a] hover:bg-[#e5e7eb]/60 hover:text-[#0a0a0c]"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </label>
                  </div>
                )}

                {tab === 'login' && forgotMode && (
                  <div className="text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setOtpSent(false);
                        setOtpCode('');
                        setOtpStatus('idle');
                        setError(null);
                      }}
                      className="text-xs font-semibold text-[#52525b] hover:text-[#0a0a0c] hover:underline"
                    >
                      Back to password login
                    </button>
                  </div>
                )}

                {tab === 'register' && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#27272a]">
                      Password
                    </span>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={tab === 'register' ? 6 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-2xl border border-[#e5e7eb] bg-[#fafafa] py-3 pr-11 pl-11 text-sm text-[#0a0a0c] placeholder-[#9ca3af] transition-colors focus:border-[#ff6501] focus:bg-white focus:ring-2 focus:ring-[#ff6501]/15 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-[#71717a] hover:bg-[#e5e7eb]/60 hover:text-[#0a0a0c]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </label>
                )}
              </>
            )}

            {tab === 'eval' && (
              <div className="space-y-3 rounded-2xl border border-[#ececef] bg-[#fafafa] p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0a0a0c]">
                  <ShieldCheck className="h-4 w-4 text-[#1ba672]" />
                  Dietary &amp; Allergen Preferences
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-xs">
                    <span className="mb-1 block font-semibold text-[#52525b]">Diet</span>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as DietType)}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold focus:border-[#ff6501] focus:outline-none"
                    >
                      <option value="veg">Veg</option>
                      <option value="jain">Jain</option>
                      <option value="egg">Egg</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block font-semibold text-[#52525b]">City</span>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold focus:border-[#ff6501] focus:outline-none"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-[#52525b]">Budget (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs font-semibold focus:border-[#ff6501] focus:outline-none"
                  />
                </label>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#52525b]">
                    Exclude Allergens
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-[#ff6501] bg-[#fff3ec] text-[#ff6501]'
                              : 'border-[#d4d4d8] bg-white text-[#52525b] hover:border-[#0a0a0c]'
                          }`}
                        >
                          {a.replace('_', ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || otpStatus === 'success'}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-80 ${
                otpStatus === 'success'
                  ? 'bg-[#10b981]'
                  : otpStatus === 'error'
                    ? 'bg-[#ef4444] hover:bg-[#dc2626]'
                    : 'bg-[#ff6501] hover:bg-[#e65a00]'
              }`}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {tab === 'login'
                ? forgotMode
                  ? otpSent
                    ? otpStatus === 'success'
                      ? 'Password Reset!'
                      : 'Reset Password & Sign In'
                    : 'Send 6-Digit OTP'
                  : 'Sign In'
                : tab === 'register'
                  ? 'Create Account'
                  : 'Start Eval Session'}
            </button>

            <p className="pt-1 text-center text-xs text-[#52525b]">
              {tab === 'login' ? (
                <>
                  New to Twiggy Genie?{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    className="font-bold text-[#ff6501] hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="font-bold text-[#ff6501] hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
