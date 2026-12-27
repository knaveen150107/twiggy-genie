import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  ShieldCheck,
  Terminal,
  UtensilsCrossed,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../lib/api';
import type { OrderPreview } from '../types';

interface ToolTraceItem {
  tool: string;
  arguments: Record<string, unknown>;
  status: string;
  summary: string;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  toolTrace?: ToolTraceItem[];
  preview?: OrderPreview | null;
  refusedForSafety?: boolean;
  clarifyingQuestion?: boolean;
}

const SAMPLE_PROMPTS = [
  'order something spicy under 300 in Bengaluru, no peanuts, I am vegetarian',
  'get me a light jain lunch in Mumbai',
  'I want prawn curry',
  'order 10 paneer biryanis in Pune',
  'something nice',
];

function renderFormattedText(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-bold text-[#0a0a0c]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="rounded bg-[#f4f4f5] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#0a0a0c]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function GeniePage() {
  const { user, city, refreshCart, navigate, showToast } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      role: 'assistant',
      text: `Hi${user ? ` ${user.name.split(' ')[0]}` : ''}! Tell me what you'd like to eat in **${city}**. I use the **8 authenticated MCP tools** to search menus, enforce diet & allergen rules, and prepare a confirmation preview before placing any order.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [constraints, setConstraints] = useState<Record<string, unknown>>({ city });
  const [sending, setSending] = useState(false);
  const [openTraceId, setOpenTraceId] = useState<number | null>(null);
  const [highValueChecks, setHighValueChecks] = useState<Record<string, boolean>>({});
  const [placingId, setPlacingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content) return;
    if (!user) {
      showToast('error', 'Please sign in first to chat and place orders.');
      navigate('/login');
      return;
    }

    const userMsg: ChatMessage = { id: Date.now(), role: 'user', text: content };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await api.chatWithGenie(content, constraints);
      setConstraints(res.constraints || {});
      const assistantMsg: ChatMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        text: res.reply,
        toolTrace: res.tool_trace,
        preview: res.pending_preview,
        refusedForSafety: res.refused_for_safety,
        clarifyingQuestion: res.clarifying_question,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (res.tool_trace?.length) {
        setOpenTraceId(assistantMsg.id);
      }
      await refreshCart();
    } catch (err) {
      const errText = err instanceof ApiError ? err.message : 'Could not reach the Genie service.';
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 2, role: 'assistant', text: `Error: ${errText}`, refusedForSafety: true },
      ]);
    } finally {
      setSending(false);
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  const handleApproveOrder = async (preview: OrderPreview) => {
    setPlacingId(preview.confirmation_id);
    try {
      const approved = Boolean(highValueChecks[preview.confirmation_id]);
      const order = await api.placeOrder(preview.confirmation_id, approved);
      await refreshCart();
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          role: 'assistant',
          text: `Order **${order.id}** from **${order.restaurant_name}** is **PLACED** (total **₹${order.total}**, ETA ~${order.eta_minutes} mins)!`,
        },
      ]);
      showToast('success', `Order ${order.id} placed!`);
      navigate(`/orders/${order.id}`);
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to place order');
    } finally {
      setPlacingId(null);
    }
  };

  return (
    <main className="mx-auto flex max-w-4xl flex-col px-2.5 pt-3 pb-6 sm:px-6 sm:pt-4 sm:pb-10">
      <div className="overflow-hidden rounded-2xl border border-[#e7e7ea] bg-white shadow-sm sm:rounded-3xl">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#f0f0f2] px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0a0a0c] text-white sm:h-10 sm:w-10 sm:rounded-2xl">
              <UtensilsCrossed className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <h1 className="font-display text-base font-extrabold text-[#0a0a0c] sm:text-lg">Twiggy Genie</h1>
              <p className="text-[11px] text-[#6b7280] sm:text-xs">
                Remote MCP (`/mcp`) · 8 tools
              </p>
            </div>
          </div>
          {user && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f7f0] px-2.5 py-1 text-[10px] font-bold text-[#1ba672] sm:px-3 sm:text-[11px]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {user.profile.diet ? user.profile.diet.toUpperCase() : 'Guardrails active'}
            </span>
          )}
        </div>

        {/* Messages */}
        <div className="h-[calc(100dvh-310px)] max-h-[600px] min-h-[340px] space-y-3.5 overflow-y-auto bg-[#fafafa] px-3.5 py-4 sm:space-y-4 sm:px-6 sm:py-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line sm:max-w-[85%] sm:px-4 sm:py-3 sm:text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#0a0a0c] text-white'
                    : msg.refusedForSafety
                      ? 'border border-amber-200 bg-amber-50 text-[#27272a]'
                      : 'border border-[#e9e9ec] bg-white text-[#27272a]'
                }`}
              >
                {msg.role === 'user' ? msg.text : renderFormattedText(msg.text)}
              </div>

              {/* Inspectable MCP Tool Trace */}
              {msg.toolTrace && msg.toolTrace.length > 0 && (
                <div className="mt-1.5 w-full max-w-[92%] sm:max-w-[85%]">
                  <button
                    type="button"
                    onClick={() => setOpenTraceId((id) => (id === msg.id ? null : msg.id))}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#52525b] hover:border-[#0a0a0c] hover:text-[#0a0a0c]"
                  >
                    <Terminal className="h-3 w-3 text-[#ff6501]" />
                    {msg.toolTrace.length} MCP tool call{msg.toolTrace.length === 1 ? '' : 's'}
                    {openTraceId === msg.id ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>

                  {openTraceId === msg.id && (
                    <div className="mt-1.5 space-y-1.5 rounded-2xl border border-[#e5e7eb] bg-white p-3 text-xs">
                      {msg.toolTrace.map((t, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fafafa] px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-mono font-bold text-[#0a0a0c]">{t.tool}</span>
                            <span className="ml-2 text-[#6b7280]">{t.summary}</span>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              t.status === 'ok'
                                ? 'bg-[#e6f7f0] text-[#1ba672]'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Explicit Approval Order Preview Card */}
              {msg.preview && (
                <div className="mt-2.5 w-full max-w-[92%] rounded-2xl border border-[#1ba672]/35 bg-white p-3.5 shadow-xs sm:max-w-[85%] sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1ba672]">
                      <CheckCircle2 className="h-4 w-4" />
                      Order Preview Ready
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#52525b]">
                      {msg.preview.confirmation_id}
                    </span>
                  </div>

                  <p className="mt-2 font-display text-sm font-bold text-[#0a0a0c]">
                    {msg.preview.restaurant_name} · Total ₹{msg.preview.total}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6b7280]">
                    {msg.preview.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </p>

                  {msg.preview.requires_high_value_approval && (
                    <label className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <input
                        type="checkbox"
                        checked={Boolean(highValueChecks[msg.preview.confirmation_id])}
                        onChange={(e) =>
                          setHighValueChecks((prev) => ({
                            ...prev,
                            [msg.preview!.confirmation_id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 accent-[#ff6501]"
                      />
                      <span>
                        <strong className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          Above ₹2,000:
                        </strong>{' '}
                        I explicitly approve placing this high-value order for ₹{msg.preview.total}.
                      </span>
                    </label>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={
                        placingId === msg.preview.confirmation_id ||
                        (msg.preview.requires_high_value_approval &&
                          !highValueChecks[msg.preview.confirmation_id])
                      }
                      onClick={() => handleApproveOrder(msg.preview!)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1ba672] px-4 py-2 text-xs font-bold text-white hover:bg-[#158f60] disabled:opacity-50"
                    >
                      {placingId === msg.preview.confirmation_id && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Approve &amp; Place Order
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/cart')}
                      className="rounded-full border border-[#e5e7eb] px-4 py-2 text-xs font-semibold text-[#0a0a0c] hover:bg-[#f4f4f5]"
                    >
                      Edit in Cart
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#6b7280]">
              <Loader2 className="h-4 w-4 animate-spin text-[#ff6501]" />
              Running MCP tools &amp; checking safety guardrails…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Sample Intent Chips */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-[#f0f0f2] bg-white px-5 py-2.5">
          {SAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={sending}
              onClick={() => sendMessage(p)}
              className="shrink-0 rounded-full border border-[#e5e7eb] bg-[#fafafa] px-3 py-1 text-[11px] font-semibold text-[#3f3f46] transition-colors hover:border-[#0a0a0c] hover:bg-white disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 border-t border-[#f0f0f2] bg-white px-5 py-3.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. spicy veg lunch under 300 in Bengaluru, no peanuts"
            className="flex-1 rounded-full border border-[#e5e7eb] bg-[#f8f8f9] px-4 py-2.5 text-sm text-[#0a0a0c] placeholder-[#9ca3af] focus:border-[#0a0a0c] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ff6501] text-white transition-colors hover:bg-[#e65a00] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </main>
  );
}
