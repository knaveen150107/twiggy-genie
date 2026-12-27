import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FastForward,
  Loader2,
  Package,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import type { Order } from '../types';

const LIFECYCLE = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;

interface OrdersPageProps {
  focusOrderId?: string;
}

export function OrdersPage({ focusOrderId }: OrdersPageProps) {
  const { user, navigate, showToast } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listOrders();
      setOrders(list);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleAdvance = async (orderId: string) => {
    setBusyId(orderId);
    try {
      const updated = await api.advanceOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      showToast('success', `Order ${orderId} → ${updated.status}`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to advance status');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (orderId: string) => {
    setBusyId(orderId);
    try {
      const updated = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      showToast('success', `Order ${orderId} cancelled`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Cannot cancel order');
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 text-center">
        <Package className="mx-auto h-12 w-12 text-[#ff5200]" />
        <h1 className="mt-4 font-display text-2xl font-extrabold text-[#02060c]">
          Sign in to track orders
        </h1>
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="mt-5 rounded-xl bg-[#ff5200] px-6 py-3 text-sm font-bold text-white hover:bg-[#e64a00]"
        >
          Go to Profile
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 pb-20 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-extrabold text-[#02060c] sm:text-3xl">
          Orders &amp; Status Simulator
        </h1>
        <p className="mt-1 text-sm text-[#686b78]">
          Track live orders and step through the Commerce API lifecycle simulator.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-[#ff5200]" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-[#e9e9eb] bg-white p-14 text-center">
          <Package className="mx-auto h-12 w-12 text-[#c5c7ce]" />
          <h2 className="mt-4 font-display text-lg font-bold text-[#02060c]">No orders yet</h2>
          <p className="mt-1 text-sm text-[#686b78]">
            Place your first order from the cart to try the live status simulator.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-5 rounded-xl bg-[#ff5200] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#e64a00]"
          >
            Browse Restaurants
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const stepIdx = LIFECYCLE.indexOf(order.status as (typeof LIFECYCLE)[number]);
            const canAdvance = order.status !== 'DELIVERED' && order.status !== 'CANCELLED';
            const canCancel = order.status === 'PLACED' || order.status === 'ACCEPTED';
            const highlighted = focusOrderId === order.id;

            return (
              <section
                key={order.id}
                className={`rounded-3xl border bg-white p-5 shadow-sm ${
                  highlighted ? 'border-[#ff5200] ring-2 ring-[#ff5200]/15' : 'border-[#e9e9eb]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#686b78]">
                        {order.id}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          order.status === 'CANCELLED'
                            ? 'bg-red-50 text-red-700'
                            : order.status === 'DELIVERED'
                              ? 'bg-[#e6f7f0] text-[#1ba672]'
                              : 'bg-[#fff3ec] text-[#ff5200]'
                        }`}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#02060c]">
                      {order.restaurant_name}
                    </h2>
                    <p className="text-xs text-[#686b78]">
                      ETA {order.eta_minutes} mins · {order.items.length} item(s) · Total ₹
                      {order.total}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleCancel(order.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}
                    {canAdvance && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleAdvance(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#02060c] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1c1c1e] disabled:opacity-50"
                      >
                        {busyId === order.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FastForward className="h-3.5 w-3.5 text-[#fc8019]" />
                        )}
                        Simulate Next Status
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress stepper */}
                {order.status !== 'CANCELLED' && (
                  <div className="mt-5 grid grid-cols-5 gap-1.5 sm:gap-2">
                    {LIFECYCLE.map((stage, i) => {
                      const done = stepIdx >= i;
                      const shortLabels: Record<string, string> = {
                        PLACED: 'Placed',
                        ACCEPTED: 'Accept',
                        PREPARING: 'Prep',
                        OUT_FOR_DELIVERY: 'OTW',
                        DELIVERED: 'Done',
                      };
                      return (
                        <div key={stage} className="text-center">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? 'bg-[#1ba672]' : 'bg-[#e9e9eb]'
                            }`}
                          />
                          <p
                            className={`mt-1.5 flex items-center justify-center gap-1 text-[9px] font-bold sm:text-[10px] ${
                              done ? 'text-[#1ba672]' : 'text-[#8b8f9c]'
                            }`}
                          >
                            {done && <CheckCircle2 className="hidden h-3 w-3 sm:inline" />}
                            <span className="sm:hidden">{shortLabels[stage]}</span>
                            <span className="hidden truncate sm:inline">{stage.replace(/_/g, ' ')}</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4 border-t border-[#f1f1f3] pt-3 text-xs text-[#686b78]">
                  {order.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
