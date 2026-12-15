'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ClientFlag } from '@/lib/flag-dto';
import { stanceLabel, timeAgo } from '@/lib/ui';
import { StatusPill } from './StatusPill';

// Server-rendered first; refreshed from /api/flags/recent while any flag is still indexing.
export function RecentFlags({ initial }: { initial: ClientFlag[] }) {
  const [flags, setFlags] = useState(initial);
  const indexing = flags.some((f) => f.status === 'indexing');

  useEffect(() => {
    if (!indexing) return;
    const id = setInterval(async () => {
      const res = await fetch('/api/flags/recent', { cache: 'no-store' }).catch(() => null);
      if (res?.ok) setFlags((await res.json()) as ClientFlag[]);
    }, 5_000);
    return () => clearInterval(id);
  }, [indexing]);

  if (flags.length === 0) return <p className="text-sm text-neutral-500">No desk flags yet.</p>;
  return (
    <ul className="space-y-1.5 text-sm">
      {flags.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <Link href={`/company/${f.ticker}`} className="font-medium underline-offset-2 hover:underline">
            {f.ticker}
          </Link>
          <Sep />
          <span>{f.aspect.replace(/_/g, ' ')}</span>
          <Sep />
          <span className={f.stance === 'red_flag' ? 'font-semibold text-red-700 dark:text-red-400' : ''}>{stanceLabel(f.stance)}</span>
          <Sep />
          <span>{f.username}</span>
          {f.kind !== 'flag' && (
            <>
              <Sep />
              <span>{f.kind}</span>
            </>
          )}
          <Sep />
          <time dateTime={f.createdAt} title={f.createdAt} suppressHydrationWarning className="text-neutral-500">
            {timeAgo(f.createdAt)}
          </time>
          <Sep />
          <StatusPill status={f.status} error={f.error} />
        </li>
      ))}
    </ul>
  );
}

function Sep() {
  return <span className="text-neutral-400">·</span>;
}
