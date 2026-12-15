'use client';

import { useParams } from 'next/navigation';
import { companyName, normalizeTicker } from '@/lib/tickers';
import { NEW_CHAT_EVENT } from '@/lib/ui';

// The layout does not receive [ticker], so the header reads it from the URL here.
// The page has already validated it; this only decides what to show.
export function WorkspaceSlot() {
  const params = useParams<{ ticker?: string }>();
  const raw = typeof params?.ticker === 'string' ? params.ticker : '';
  const ticker = raw ? normalizeTicker(raw) : null;
  if (!ticker) return null;
  return (
    <>
      <span className="font-medium">
        {ticker} — {companyName(ticker)}
      </span>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(NEW_CHAT_EVENT))}
        className="rounded border border-neutral-300 px-2 py-0.5 text-xs hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
      >
        New chat
      </button>
    </>
  );
}
