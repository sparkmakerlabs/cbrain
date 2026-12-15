// Fixed-window counter in process memory. Enough for one Next.js server.
export function createRateLimiter(o: { limit: number; windowMs: number; now?: () => number }) {
  const now = o.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();

  function prune(t: number) {
    for (const [key, w] of windows) if (t - w.start >= o.windowMs) windows.delete(key);
  }

  return {
    // True when the hit is allowed, false when the key is over the limit for this window.
    hit(key: string): boolean {
      const t = now();
      if (windows.size > 10_000) prune(t);
      const w = windows.get(key);
      if (!w || t - w.start >= o.windowMs) {
        windows.set(key, { start: t, count: 1 });
        return true;
      }
      w.count += 1;
      return w.count <= o.limit;
    },
  };
}
