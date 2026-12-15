import { createRateLimiter } from '@/lib/rate-limit';
test('allows 5 hits per window, blocks the 6th, resets after the window', () => {
  let t = 0;
  const rl = createRateLimiter({ limit: 5, windowMs: 60_000, now: () => t });
  for (let i = 0; i < 5; i++) expect(rl.hit('k')).toBe(true);
  expect(rl.hit('k')).toBe(false);
  expect(rl.hit('other')).toBe(true);
  t = 60_001;
  expect(rl.hit('k')).toBe(true);
});
