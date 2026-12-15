'use client';

import { useState } from 'react';
import type { MemoryItem, RecallResult } from '@/lib/harness/types';
import { memoryChipLabel } from '@/lib/ui';

const INDEXING_COPY = 'Memory is indexing a new flag. Ask again in 30 seconds.';

export function MemoryCard({ result }: { result?: RecallResult }) {
  const [open, setOpen] = useState<number | null>(null);

  if (!result) {
    return (
      <Shell tone="neutral">
        <span className="h-2 w-2 animate-spin rounded-full border border-neutral-500 border-t-transparent" />
        <span>Recalling desk memory…</span>
      </Shell>
    );
  }
  if (result.state === 'offline') {
    return (
      <Shell tone="red">
        <span className="font-medium">Memory offline</span>
        <span>— desk view unavailable.</span>
      </Shell>
    );
  }
  if (result.state === 'empty') {
    return (
      <Shell tone="neutral">
        <span className="font-medium">Memory used (0)</span>
        <span>No prior desk views</span>
      </Shell>
    );
  }

  const items: MemoryItem[] = Array.isArray(result.items) ? result.items : [];
  return (
    <div className="my-2 rounded-md border border-neutral-200 bg-neutral-50 p-2 text-xs dark:border-neutral-800 dark:bg-neutral-900">
      <div className="mb-1 font-medium">Memory used ({items.length})</div>
      {result.state === 'indexing' && <p className="mb-1 text-amber-700 dark:text-amber-300">{INDEXING_COPY}</p>}
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
            className={`rounded-full border px-2 py-0.5 font-mono ${
              item.scope === 'public'
                ? 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200'
                : 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200'
            } ${open === i ? 'ring-1 ring-current' : ''}`}
          >
            {memoryChipLabel(item)}
          </button>
        ))}
      </div>
      {open !== null && items[open] && (
        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded border border-neutral-200 bg-white p-2 font-sans text-xs text-neutral-800 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200">
          {items[open].text}
        </pre>
      )}
    </div>
  );
}

function Shell({ tone, children }: { tone: 'neutral' | 'red'; children: React.ReactNode }) {
  return (
    <div
      className={`my-2 flex items-center gap-1.5 rounded-md border p-2 text-xs ${
        tone === 'red'
          ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200'
          : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
      }`}
    >
      {children}
    </div>
  );
}
