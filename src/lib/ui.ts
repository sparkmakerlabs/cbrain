import type { MemoryItem } from '@/lib/harness/types';

// Pure helpers for client components. No server imports here.

export function memoryChipLabel(item: MemoryItem): string {
  if (item.scope === 'public') return item.ticker ? `${item.ticker} snapshot · public` : 'public';
  const parts = [item.analyst, item.aspect, item.stance, item.date?.slice(0, 10)].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(' · ') : 'desk memory';
}

// Flag log dates. A date-only value ("2026-11-20") is a calendar day: format it in UTC, or a
// US time zone shows the day before. A full timestamp is shown in the viewer's time zone.
export function flagDate(iso: string, timeZone?: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const d = new Date(t);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: dateOnly ? 'UTC' : timeZone });
  if (dateOnly) return day;
  const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  return `${day} ${time}`;
}

export function toolChipLabel(name: string, input: unknown): string {
  const endpoint =
    input && typeof input === 'object' && typeof (input as { endpoint?: unknown }).endpoint === 'string'
      ? (input as { endpoint: string }).endpoint
      : undefined;
  return endpoint ? `FMP · ${name} · ${endpoint}` : `FMP · ${name}`;
}

const GENERIC_CHAT_ERROR = 'The answer could not be completed. Try again.';

// The transport puts the response body in error.message and the status in statusCode.
export function chatErrorMessage(err: unknown): string {
  const status = (err as { statusCode?: unknown } | null)?.statusCode;
  if (status === 401) return 'Your session ended. Sign in again.';
  const raw = err instanceof Error ? err.message : '';
  try {
    const body = JSON.parse(raw) as { error?: unknown };
    if (typeof body.error === 'string' && body.error.length > 0 && body.error.length <= 200) return body.error;
  } catch {
    // not JSON: fall through to the generic text
  }
  return GENERIC_CHAT_ERROR;
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  const w = Math.floor(d / 7);
  if (w < 5) return `${w}w ago`;
  return iso.slice(0, 10);
}

export function stanceLabel(stance: string): string {
  return stance === 'red_flag' ? 'RED FLAG' : stance.replace(/_/g, ' ');
}

// The header's "New chat" button and the Chat component talk through this window event,
// because the button lives in the layout and the chat state lives in the page.
export const NEW_CHAT_EVENT = 'cbrain:new-chat';
