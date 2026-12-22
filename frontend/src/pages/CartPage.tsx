import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import type { OrderPreview } from '../types';
import { VegBadge } from '../components/VegBadge';

export function CartPage() {
  const { user, cart, updateCartQty, clearCart, refreshCart, navigate, showToast } = useApp();
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueApproved, setHighValueApproved] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [placing, setPlacing] = useState(false);

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fff3ec] text-[#ff5200]">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-[#02060c]">
          Sign in to view your cart
        </h1>
        <p className="mt-2 text-sm text-[#686b78]">
          Every cart is isolated per user and protected by backend diet &amp; allergen checks.
        </p>
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="mt-6 rounded-xl bg-[#ff5200] px-6 py-3 text-sm font-bold text-white hover:bg-[#e64a00]"
        >
          Go to Sign In / Eval Profile
        </button>
      </main>
    );
  }

  const items = cart?.items ?? [];
  const subtotal = cart?.subtotal ?? 0;
  const deliveryFee = subtotal > 0 ? (subtotal >= 499 ? 0 : 29) : 0;
  const taxes = subtotal > 0 ? Math.round(subtotal * 0.05) : 0;
  const grandTotal = subtotal + deliveryFee + taxes;

  const handleQty = async (dishId: string, qty: number) => {
    setPreview(null);
    setHighValueApproved(false);
    await updateCartQty(dishId, qty);
  };

  const handlePreview = async () => {
    setLoadingPreview(true);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setHighValueApproved(false);
      showToast('success', `Order preview ready (${p.confirmation_id})`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to preview order');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setPlacing(true);
    try {
      const order = await api.placeOrder(preview.confirmation_id, highValueApproved);
      await refreshCart();
      showToast('success', `Order ${order.id} placed!`);
      navigate(`/orders/${order.id}`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to place order');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 pb-20 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#02060c] sm:text-3xl">
            Your Cart
          </h1>
          {cart?.restaurant_name && (
            <button
              type="button"
              onClick={() => cart.restaurant_id && navigate(`/restaurant/${cart.restaurant_id}`)}
              className="mt-0.5 text-sm font-semibold text-[#ff5200] hover:underline"
            >
              {cart.restaurant_name}
            </button>
          )}
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              clearCart();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e9e9eb] bg-white px-3 py-2 text-xs font-semibold text-[#686b78] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Cart
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-[#e9e9eb] bg-white p-14 text-center">
          <ShoppingBag className="mx-auto h-12 w-12 text-[#c5c7ce]" />
          <h2 className="mt-4 font-display text-lg font-bold text-[#02060c]">
            Your cart is empty
          </h2>
          <p className="mt-1 text-sm text-[#686b78]">
            Browse restaurants to add dishes filtered for your dietary profile.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-5 rounded-xl bg-[#ff5200] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#e64a00]"
          >
            Explore Restaurants
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {cart?.eta && (
              <div className="flex items-center gap-3 rounded-2xl bg-[#f0fdf4] p-4 text-emerald-900">
                <Clock className="h-5 w-5 shrink-0 text-[#1ba672]" />
                <div className="text-xs">
                  <p className="font-bold">
                    Estimated Delivery: {cart.eta.total_eta_minutes} mins
                  </p>
                  <p className="mt-0.5 text-emerald-800/80">
                    {cart.eta.prep_minutes}m prep + {cart.eta.travel_minutes}m travel (
                    {cart.eta.distance_km.toFixed(1)} km) + {cart.eta.handoff_minutes}m handoff
                  </p>
                </div>
              </div>
            )}

            <div className="divide-y divide-[#e9e9eb] rounded-3xl border border-[#e9e9eb] bg-white px-5">
              {items.map((item) => (
                <div key={item.dish_id} className="flex items-center justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <VegBadge type={item.veg_type} />
                      <span className="truncate text-sm font-bold text-[#02060c]">
                        {item.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#686b78]">₹{item.unit_price} each</p>
                  </div>

                  <div className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#d4d5d9] bg-white px-1.5 text-[#1ba672]">
                    <button
                      type="button"
                      onClick={() => handleQty(item.dish_id, item.quantity - 1)}
                      aria-label={`Remove one ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[16px] text-center text-xs font-extrabold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQty(item.dish_id, item.quantity + 1)}
                      aria-label={`Add one ${item.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <span className="w-16 text-right text-sm font-bold text-[#02060c]">
                    ₹{item.line_total}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-2.5 rounded-3xl border border-[#e9e9eb] bg-white p-5 text-sm">
              <h2 className="font-display text-xs font-bold tracking-wider text-[#686b78] uppercase">
                Bill Details
              </h2>
              <div className="flex justify-between text-[#3d4152]">
                <span>Item Total</span>
                <span>₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-[#3d4152]">
                <span>Delivery Fee {subtotal >= 499 ? '(Free ≥ ₹499)' : ''}</span>
                <span className={deliveryFee === 0 ? 'font-semibold text-[#1ba672]' : ''}>
                  {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
                </span>
              </div>
              <div className="flex justify-between text-[#3d4152]">
                <span>GST &amp; Charges (5%)</span>
                <span>₹{taxes}</span>
              </div>
              <div className="flex justify-between border-t border-[#e9e9eb] pt-3 font-display text-lg font-extrabold text-[#02060c]">
                <span>To Pay</span>
                <span>₹{grandTotal}</span>
              </div>
            </div>

            {!preview ? (
              <button
                type="button"
                disabled={loadingPreview}
                onClick={handlePreview}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff5200] px-5 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#e64a00] disabled:opacity-60"
              >
                {loadingPreview ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Preview Order &amp; Issue Confirmation ID
              </button>
            ) : (
              <div className="space-y-3 rounded-3xl border border-[#1ba672]/30 bg-[#f0fdf4] p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 text-[#1ba672]" />
                  Confirmation Ready
                </div>
                <div className="rounded-xl bg-white p-3 text-xs">
                  <span className="text-[#686b78]">Confirmation ID</span>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#02060c]">
                    {preview.confirmation_id}
                  </p>
                </div>

                {preview.requires_high_value_approval && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <input
                      type="checkbox"
                      checked={highValueApproved}
                      onChange={(e) => setHighValueApproved(e.target.checked)}
                      className="mt-0.5 accent-[#ff5200]"
                    />
                    <span>
                      <strong className="flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        High-value order (&gt; ₹2,000)
                      </strong>
                      I explicitly approve placing this order for ₹{preview.total}.
                    </span>
                  </label>
                )}

                <button
                  type="button"
                  disabled={placing || (preview.requires_high_value_approval && !highValueApproved)}
                  onClick={handlePlaceOrder}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1ba672] px-5 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#158f60] disabled:opacity-50"
                >
                  {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Confirm &amp; Place Order (₹{preview.total})
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
