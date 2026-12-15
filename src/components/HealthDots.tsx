'use client';

import { useEffect, useState } from 'react';

type Dot = { ok: boolean | null; detail: string };
const CHECKING: Dot = { ok: null, detail: 'Checking…' };

export function HealthDots() {
  const [memory, setMemory] = useState<Dot>(CHECKING);
  const [market, setMarket] = useState<Dot>(CHECKING);

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) throw new Error(res.status === 401 ? 'Signed out.' : `Health check failed (HTTP ${res.status}).`);
        const r = (await res.json()) as {
          cognee: { ok: boolean; detail: string };
          cogneeTools: { ok: boolean; detail: string };
          market: { ok: boolean; detail: string };
        };
        if (!alive) return;
        const memOk = r.cognee.ok && r.cogneeTools.ok;
        setMemory({ ok: memOk, detail: memOk ? 'Memory OK' : `Memory down: ${!r.cognee.ok ? r.cognee.detail : r.cogneeTools.detail}` });
        setMarket({ ok: r.market.ok, detail: r.market.ok ? 'Market data OK' : `Market data down: ${r.market.detail}` });
      } catch (err) {
        if (!alive) return;
        const detail = err instanceof Error ? err.message : 'Health check failed.';
        setMemory({ ok: false, detail });
        setMarket({ ok: false, detail });
      }
    }
    void poll();
    const id = setInterval(poll, 30_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <span className="flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-400">
      <DotLabel label="Memory" dot={memory} />
      <DotLabel label="Market data" dot={market} />
    </span>
  );
}

function DotLabel({ label, dot }: { label: string; dot: Dot }) {
  const color = dot.ok === null ? 'bg-neutral-400' : dot.ok ? 'bg-emerald-500' : 'bg-red-500';
  const state = dot.ok === null ? 'checking' : dot.ok ? 'ok' : 'down';
  return (
    <span className="flex items-center gap-1" title={dot.detail} aria-label={`${label}: ${state}. ${dot.detail}`}>
      {label}
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} data-health={state} />
    </span>
  );
}
