'use client';

import { useEffect, useState } from 'react';
import type { ClientFlag } from '@/lib/flag-dto';
import { flagDate, stanceLabel } from '@/lib/ui';
import { StatusPill } from './StatusPill';

const POLL_MS = 3_000;

async function fetchFlags(ticker: string): Promise<ClientFlag[]> {
  const res = await fetch(`/api/flags?ticker=${encodeURIComponent(ticker)}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status === 401 ? 'Your session ended. Sign in again.' : 'The flag log could not be loaded.');
  return (await res.json()) as ClientFlag[];
}

export function FlagLog({ ticker, refreshKey }: { ticker: string; refreshKey: number }) {
  const [flags, setFlags] = useState<ClientFlag[] | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true; // a slow, older response must not overwrite a newer one
    fetchFlags(ticker).then(
      (rows) => {
        if (!alive) return;
        setFlags(rows);
        setError('');
      },
      (err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : 'The flag log could not be loaded.');
      },
    );
    return () => {
      alive = false;
    };
  }, [ticker, refreshKey, tick]);

  // Poll only while a row is still indexing; stop as soon as none is.
  const indexing = flags?.some((f) => f.status === 'indexing') ?? false;
  useEffect(() => {
    if (!indexing) return;
    const id = setInterval(() => setTick((t) => t + 1), POLL_MS);
    return () => clearInterval(id);
  }, [indexing]);

  return (
    <section aria-labelledby="flag-log-title" className="flex min-h-0 flex-col">
      <h2 id="flag-log-title" className="border-b border-neutral-200 px-3 py-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:border-neutral-800">
        Desk flag log · {ticker}
      </h2>
      <div className="flex-1 overflow-y-auto px-3 py-2 text-sm">
        {error && (
          <p role="alert" className="mb-2 text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        {flags === null && !error && <p className="text-neutral-500">Loading…</p>}
        {flags?.length === 0 && <p className="text-neutral-500">No desk flags on {ticker} yet.</p>}
        <ul className="space-y-3">
          {flags?.map((f) => (
            <li key={f.id}>
              <div className="flex flex-wrap items-center gap-x-1.5">
                <span className={f.stance === 'red_flag' ? 'text-red-600' : 'text-neutral-400'} aria-hidden>
                  ●
                </span>
                <span className="font-medium">{f.username}</span>
                <span className="text-neutral-400">·</span>
                <span>{f.aspect.replace(/_/g, ' ')}</span>
                <span className="text-neutral-400">·</span>
                <span className={f.stance === 'red_flag' ? 'font-semibold text-red-700 dark:text-red-400' : ''}>{stanceLabel(f.stance)}</span>
                {f.kind !== 'flag' && (
                  <>
                    <span className="text-neutral-400">·</span>
                    <span>{f.kind}</span>
                  </>
                )}
              </div>
              {f.comment && <p className="mt-0.5 line-clamp-3 text-neutral-700 italic dark:text-neutral-300">&ldquo;{f.comment}&rdquo;</p>}
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
                <time dateTime={f.createdAt}>{flagDate(f.createdAt)}</time>
                <span>·</span>
                <StatusPill status={f.status} error={f.error} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
