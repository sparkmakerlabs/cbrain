import { createHealthChecker } from '@/lib/health';
const ok = { ok: true, detail: 'ok' };
test('caches the market check for 10 minutes but not the cognee check', async () => {
  let t = 0; const market = vi.fn().mockResolvedValue(ok); const cognee = vi.fn().mockResolvedValue(ok);
  const h = createHealthChecker({ checkCognee: cognee, checkCogneeTools: vi.fn().mockResolvedValue({ ...ok, tools: ['recall'] }), checkMarket: market, now: () => t });
  await h.check(); t = 599_000; await h.check();
  expect(market).toHaveBeenCalledTimes(1); expect(cognee).toHaveBeenCalledTimes(2);
  t = 600_001; await h.check(); expect(market).toHaveBeenCalledTimes(2);
});
test('a throwing check reports ok false with a short reason', async () => {
  const h = createHealthChecker({ checkCognee: async () => { throw new Error('x'.repeat(500)); },
    checkCogneeTools: vi.fn().mockResolvedValue({ ...ok, tools: [] }), checkMarket: vi.fn().mockResolvedValue(ok) });
  const r = await h.check();
  expect(r.cognee.ok).toBe(false); expect(r.cognee.detail.length).toBeLessThanOrEqual(120);
});
test('every reason is redacted and cut, returned or thrown', async () => {
  const leaky = 'upstream failed https://x.test/api?apikey=abc123SECRET&symbol=AAPL token=tok456 ' + 'y'.repeat(300);
  const h = createHealthChecker({
    checkCognee: async () => { throw new Error(leaky); },
    checkCogneeTools: vi.fn().mockResolvedValue({ ok: false, detail: leaky, tools: [] }),
    checkMarket: async () => ({ ok: false, detail: leaky }),
  });
  const r = await h.check();
  for (const c of [r.cognee, r.cogneeTools, r.market]) {
    expect(c.detail).not.toMatch(/abc123SECRET|tok456/);
    expect(c.detail.length).toBeLessThanOrEqual(120);
  }
  expect(r.market.detail).toContain('apikey=[redacted]');
});
